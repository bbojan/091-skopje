#include "SkKit.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/Texture2D.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/ConfigCacheIni.h"
#include "Misc/Paths.h"

FSkB FSkB::Axis(const FVector& a, double r)
{
	const double c = FMath::Cos(r), s = FMath::Sin(r);
	auto T = [&](const FVector& v) { const FVector x(a.Y * v.Z - a.Z * v.Y, a.Z * v.X - a.X * v.Z, a.X * v.Y - a.Y * v.X); return v * c + x * s + a * ((a | v) * (1 - c)); };
	FSkB b; b.X = T(b.X); b.Y = T(b.Y); b.Z = T(b.Z);
	return b;
}
FSkB FSkB::Arc(const FVector& From, const FVector& To)
{
	const FVector a = From.GetSafeNormal(), b = To.GetSafeNormal();
	const FVector x(a.Y * b.Z - a.Z * b.Y, a.Z * b.X - a.X * b.Z, a.X * b.Y - a.Y * b.X);
	const double s = x.Size(), c = a | b;
	if (s < 1e-9) return c > 0 ? FSkB() : Axis(FMath::Abs(a.Y) < 0.9 ? FVector(0, 1, 0) : FVector(1, 0, 0), PI);
	return Axis(x / s, FMath::Atan2(s, c));
}

ASkStage::ASkStage()
{
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	RootComponent->SetMobility(EComponentMobility::Movable);
}
USceneComponent* ASkStage::Node(USceneComponent* Parent)
{
	USceneComponent* C = NewObject<USceneComponent>(this);
	C->SetMobility(EComponentMobility::Movable);
	C->SetupAttachment(Parent ? Parent : RootComponent.Get());
	C->RegisterComponent();
	return C;
}
UStaticMeshComponent* ASkStage::Mesh(UStaticMesh* S, UMaterialInterface* M, bool bShadow, USceneComponent* Parent)
{
	UStaticMeshComponent* C = NewObject<UStaticMeshComponent>(this);
	C->SetMobility(EComponentMobility::Movable);
	C->SetStaticMesh(S);
	if (M) C->SetMaterial(0, M);
	C->SetCastShadow(bShadow);
	C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	C->SetGenerateOverlapEvents(false);
	C->SetupAttachment(Parent ? Parent : RootComponent.Get());
	C->RegisterComponent();
	return C;
}
UInstancedStaticMeshComponent* ASkStage::Multi(UStaticMesh* S, UMaterialInterface* M, int32 n, int32 Floats, bool bShadow, const TArray<FTransform>* Xf)
{
	UInstancedStaticMeshComponent* C = NewObject<UInstancedStaticMeshComponent>(this);
	C->SetMobility(EComponentMobility::Movable);
	C->SetStaticMesh(S);
	C->SetMaterial(0, M);
	C->SetCastShadow(bShadow);
	C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	C->SetGenerateOverlapEvents(false);
	C->bDisableCollision = true;
	C->SetNumCustomDataFloats(Floats);
	C->SetupAttachment(RootComponent);
	TArray<FTransform> I;
	if (!Xf) I.Init(FTransform::Identity, n);
	C->AddInstances(Xf ? *Xf : I, false);
	C->RegisterComponent();
	return C;
}

FSkModel ASkStage::Model(const FString& Name, UTexture2D* Sign)
{
	FSkModel R;
	const TSharedPtr<FSkBake> B = Sk::Shared();
	const TArray<TSharedPtr<FJsonValue>>* L;
	const FJ Models = B ? Sk::Obj(B->Index, TEXT("models")) : nullptr;
	if (!Models || !Models->TryGetArrayField(FStringView(Name), L)) return R;
	TArray<USceneComponent*> Made;
	for (const TSharedPtr<FJsonValue>& V : *L)
	{
		const FJ n = V->AsObject();
		const FString G = Sk::Str(n, TEXT("geo")), Look = Sk::Str(n, TEXT("look")), Nm = Sk::Str(n, TEXT("name"));
		const int32 p = (int32)Sk::Num(n, TEXT("parent"), -1);
		USceneComponent* At = p >= 0 ? Made[p] : nullptr, *O;
		if (!G.IsEmpty())
		{
			UMaterialInterface* M = Sk::Mat(TEXT("M_Plain"));
			if (Look == TEXT("two")) M = Sk::Mat(TEXT("M_PlainTwo"));
			else if (Look == TEXT("flag") || Look == TEXT("roundel") || Look == TEXT("sign"))
			{
				UMaterialInstanceDynamic* D = Sk::Dyn(TEXT("M_Textured"));
				if (UTexture2D* T = Look == TEXT("sign") && Sign ? Sign : Sk::Picture(Look == TEXT("roundel") ? TEXT("roundel.png") : TEXT("flag.png"))) D->SetTextureParameterValue(TEXT("Tex"), T);
				M = D;
			}
			else if (Look == TEXT("glass") || Look == TEXT("vapour"))
			{
				UMaterialInstanceDynamic* D = Sk::Dyn(TEXT("M_Glass"));
				D->SetScalarParameterValue(TEXT("OwnAlpha"), 0);
				Sk::Vec(D, TEXT("Tint"), 1, 1, 1, Name == TEXT("eject") ? 0.8 : Look == TEXT("vapour") ? 0.35 : 0.45);
				M = D;
			}
			else if (Look == TEXT("glow")) M = Sk::Mat(TEXT("M_Flame"));
			O = Mesh(Sk::Geo(G), M, Look == TEXT("solid") || Look == TEXT("two") || Look == TEXT("flag"), At);
		}
		else O = Node(At);
		const TArray<TSharedPtr<FJsonValue>>& m = n->GetArrayField(TEXT("m"));
		auto v = [&](int32 i) { return FVector(m[i]->AsNumber(), m[i + 1]->AsNumber(), m[i + 2]->AsNumber()); };
		O->SetRelativeTransform(UXform(v(0), v(4), v(8), v(12)));
		if (!Nm.IsEmpty()) R.Named.Add(Nm, O);
		if (p < 0) { R.Root = O; const FVector s = O->GetRelativeScale3D(); R.Base = FVector(s.X, s.Z, s.Y); }
		Made.Add(O);
	}
	return R;
}

namespace SkKit
{
	static TMap<FString, TStrongObjectPtr<UStaticMesh>> GMade;
	static UStaticMesh* Keep(const FString& K, TFunctionRef<FSkArrays()> F, bool bBoundless)
	{
		if (TStrongObjectPtr<UStaticMesh>* G = GMade.Find(K)) return G->Get();
		UStaticMesh* S = From(F(), bBoundless);
		GMade.Add(K, TStrongObjectPtr<UStaticMesh>(S));
		return S;
	}
	void Drop() { GMade.Empty(); }

	void Put(USceneComponent* c, const FSkB& b, const FVector& o) { if (c) c->SetRelativeTransform(b.At(o)); }
	void Vis(USceneComponent* c, bool b) { if (c && c->GetVisibleFlag() != b) c->SetVisibility(b, true); }
	UMaterialInstanceDynamic* Plain(const FString& H, bool bTwo)
	{
		UMaterialInstanceDynamic* M = Sk::Dyn(bTwo ? TEXT("M_PlainTwo") : TEXT("M_Plain"));
		const FVector c = HexV(H); Sk::Vec(M, TEXT("Tint"), c.X, c.Y, c.Z, 0);
		return M;
	}
	UStaticMesh* From(const FSkArrays& A, bool bBoundless)
	{
		const TSharedPtr<FSkMeshData> D = A.Make();
		if (!D) return nullptr;
		if (bBoundless) D->Render->Bounds = FBoxSphereBounds(FVector::ZeroVector, FVector(2e7), 4e7);
		return Sk::MakeMesh(D, Sk::Mat(TEXT("M_Plain")));
	}
	static void AddQuad(FSkArrays& A) // −1…1 × 0…1, also as its UV
	{
		const FVector n(0, 0, 1); int32 v[4]; int32 k = 0;
		for (const FVector2f& c : { FVector2f(-1, 0), FVector2f(1, 0), FVector2f(1, 1), FVector2f(-1, 1) }) v[k++] = A.V(FVector(c.X, c.Y, 0), n, c);
		A.Quad(v[0], v[1], v[2], v[3]);
	}
	UStaticMesh* Billboard() { return Keep(TEXT("bill"), [] { FSkArrays A; AddQuad(A); return A; }, true); }
	UStaticMesh* FlatSquare()
	{
		return Keep(TEXT("flat"), [] { FSkArrays A; const FVector n(0, 1, 0); int32 v[4], k = 0;
			for (const FVector2f& c : { FVector2f(0, 0), FVector2f(1, 0), FVector2f(1, 1), FVector2f(0, 1) }) v[k++] = A.V(FVector(c.X - 0.5, 0, c.Y - 0.5), n, c);
			A.Quad(v[0], v[1], v[2], v[3]); return A; }, false);
	}
	UStaticMesh* Quads(int32 n, int32 Seed)
	{
		return Keep(FString::Printf(TEXT("quads%d_%d"), n, Seed), [&] { FSkArrays A; FRandomStream R(Seed);
			for (int32 i = 0; i < n; i++) { AddQuad(A); const FVector4f f(R.FRand(), R.FRand(), R.FRand(), R.FRand()); for (int32 k = 0; k < 4; k++) A.F.Add(f); }
			return A; }, true);
	}
	UStaticMesh* Tube(double r0, double r1, double h, int32 n, bool bCaps)
	{
		return Keep(FString::Printf(TEXT("tube%f_%f_%f_%d%d"), r0, r1, h, n, bCaps), [&] { FSkArrays A;
			for (int32 i = 0; i <= n; i++) { const double a = i * 2 * PI / n; const FVector d(FMath::Cos(a), 0, FMath::Sin(a)); A.V(d * r0 + FVector(0, -h / 2, 0), d); A.V(d * r1 + FVector(0, h / 2, 0), d); if (i) { const int32 k = i * 2; A.Quad(k - 2, k, k + 1, k - 1); } }
			if (bCaps) for (int32 s = -1; s <= 1; s += 2) { const int32 c = A.V(FVector(0, s * h / 2, 0), FVector(0, s, 0));
				for (int32 i = 0; i <= n; i++) { const double a = i * 2 * PI / n, r = s < 0 ? r0 : r1; const int32 k = A.V(FVector(FMath::Cos(a) * r, s * h / 2, FMath::Sin(a) * r), FVector(0, s, 0)); if (i) A.X.Append({ (uint32)c, (uint32)(s > 0 ? k - 1 : k), (uint32)(s > 0 ? k : k - 1) }); } }
			return A; }, false);
	}
	UStaticMesh* Ring(double r0, double r1)
	{
		return Keep(FString::Printf(TEXT("ring%f_%f"), r0, r1), [&] { FSkArrays A;
			for (int32 i = 0; i <= 48; i++) { const double a = i * PI / 24; const FVector d(FMath::Cos(a), 0, FMath::Sin(a)); A.V(d * r0, FVector(0, 1, 0)); A.V(d * r1, FVector(0, 1, 0)); if (i) A.Quad(i * 2 - 2, i * 2, i * 2 + 1, i * 2 - 1); }
			return A; }, false);
	}
	UStaticMesh* Box(double x, double y, double z)
	{
		return Keep(FString::Printf(TEXT("box%f_%f_%f"), x, y, z), [&] { FSkArrays A; const FVector s(x / 2, y / 2, z / 2);
			for (int32 a = 0; a < 3; a++) for (int32 q = -1; q <= 1; q += 2)
			{
				FVector n(0), u(0), v(0); n[a] = q; u[(a + 1) % 3] = 1; v[(a + 2) % 3] = q; int32 k[4], i = 0;
				for (const FVector2D& c : { FVector2D(-1, -1), FVector2D(-1, 1), FVector2D(1, 1), FVector2D(1, -1) }) k[i++] = A.V((n + u * c.X + v * c.Y) * s, n);
				A.Quad(k[0], k[1], k[2], k[3]);
			}
			return A; }, false);
	}
	UStaticMesh* Lines(const TArray<FVector>& P, double w)
	{
		FSkArrays A;
		for (int32 i = 0; i + 1 < P.Num(); i += 2) for (const FVector& s : { FVector(w, 0, 0), FVector(0, 0, w) })
		{
			const FVector n(0, 1, 0);
			A.Quad(A.V(P[i] - s, n), A.V(P[i] + s, n), A.V(P[i + 1] + s, n), A.V(P[i + 1] - s, n));
		}
		return From(A);
	}
}

// ----------------------------------------------------------------
void FSkParticles::Init(ASkStage* S, int32 N, UMaterialInterface* M, int32 Sort)
{
	Cap = N; Buf.SetNumZeroed(N * 9);
	C = S->Multi(SkKit::Billboard(), M, N, 9);
	C->SetTranslucentSortPriority(Sort);
	C->SetVisibility(false);
}
void FSkParticles::Emit(const FVector& p, const FVector& v, double Life, double s0, double s1, const FVector& c0, const FVector& c1, double a, double Fall, double Rise, double Delay)
{
	if (P.Num() >= Cap) P.RemoveAt(0, 1, EAllowShrinking::No);
	P.Add({ p, v, c0, c1, -Delay, Life, s0, s1, a, Fall, Rise, Rnd() });
}
void FSkParticles::Step(double Dt)
{
	if (!P.Num() && !Shown) return;
	const double Df = FMath::Exp(-Dt * 0.6), Da = FMath::Exp(-Dt * 2.2);
	int32 n = 0, k = 0;
	for (int32 i = 0; i < P.Num(); i++)
	{
		FP e = P[i];
		e.Age += Dt;
		if (e.Age >= e.Life) continue;
		if (e.Age >= 0)
		{
			e.v *= e.Fall ? Df : Da; e.v.Y -= 30 * e.Fall * Dt;
			e.p += (e.v + FVector(4, 2, 0) * e.Rise) * Dt;
			const double t = e.Age / e.Life, s = e.s0 + (e.s1 - e.s0) * FMath::Sqrt(t);
			const FVector c = FMath::Lerp(e.c0, e.c1, FMath::Min(1.0, t * 1.6));
			float* o = &Buf[k++ * 9];
			o[0] = e.p.X; o[1] = e.p.Y + s * 0.7 * e.Rise; o[2] = e.p.Z; o[3] = s; o[4] = c.X; o[5] = c.Y; o[6] = c.Z; o[7] = e.a * (1 - SStep(0.55, 1, t)); o[8] = e.Seed;
		}
		P[n++] = e;
	}
	P.SetNum(n, EAllowShrinking::No);
	for (int32 i = k; i < Shown; i++) Buf[i * 9 + 3] = 0;
	const int32 m = FMath::Max(k, Shown);
	if (m) C->SetCustomData(0, m - 1, TConstArrayView<float>(Buf.GetData(), m * 9), true);
	Shown = k;
	SkKit::Vis(C, k > 0);
}
void FSkParticles::Clear() { P.Empty(); Step(0); }

// ----------------------------------------------------------------
bool FSkPrefs::bFrozen = false;
static FConfigFile& Conf()
{
	static FConfigFile F; static bool b = false;
	if (!b) { b = true; F.Read(FPaths::ProjectSavedDir() / TEXT("091.ini")); }
	return F;
}
FString FSkPrefs::Txt(const TCHAR* K, const FString& D) { FString V; return Conf().GetString(TEXT("091"), K, V) ? V : D; }
double FSkPrefs::Num(const TCHAR* K, double D) { const FString V = Txt(K); return V.IsEmpty() ? D : FCString::Atod(*V); }
bool FSkPrefs::On(const TCHAR* K, bool D) { const FString V = Txt(K); return V.IsEmpty() ? D : V == TEXT("1"); }
void FSkPrefs::Put(const FString& K, const FString& V)
{
	Conf().SetString(TEXT("091"), *K, *V);
	if (!bFrozen) Conf().Write(FPaths::ProjectSavedDir() / TEXT("091.ini"));
}
