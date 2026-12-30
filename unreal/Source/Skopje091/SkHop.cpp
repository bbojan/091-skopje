#include "SkHop.h"
#include "SkApp.h"
#include "SkMap.h"
#include "Async/Async.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/Texture2D.h"
#include "Materials/MaterialInstanceDynamic.h"

FSkCountry& FSkCountry::Get()
{
	static FSkCountry C;
	if (C.nx) return C;
	C.Bake = FSkBake::OpenAt(Sk::DataDir() / TEXT("country"));
	if (!C.Bake) return C;
	const FJ& X = C.Bake->Index; const FJ M = Sk::Obj(X, TEXT("meta")), B = Sk::Obj(M, TEXT("box"));
	C.nx = Sk::Num(M, TEXT("nx")); C.nz = Sk::Num(M, TEXT("nz")); C.cell = Sk::Num(M, TEXT("cell")); C.lo = Sk::Num(M, TEXT("min"));
	C.kx = Sk::Num(M, TEXT("kx")); C.ky = Sk::Num(M, TEXT("ky")); C.W = Sk::Num(B, TEXT("w")); C.N = Sk::Num(B, TEXT("n"));
	C.h = C.Bake->Array<int16>(X, TEXT("h")); C.Cover = C.Bake->Array<uint8>(X, TEXT("cover")); C.Zone = C.Bake->Array<uint8>(X, TEXT("zone"));
	C.zw = Sk::Num(X, TEXT("zw")); C.zh = Sk::Num(X, TEXT("zh"));
	int32 i = 0;
	for (const TSharedPtr<FJsonValue>& p : X->GetArrayField(TEXT("pal"))) if (i < 8) C.Pal[i++] = Sk::V3(p->AsArray());
	return C;
}
const TArray<FSkZone>& FSkCountry::Zones()
{
	static TArray<FSkZone> Z;
	if (!Z.Num()) for (const TSharedPtr<FJsonValue>& V : Sk::App()->GetArrayField(TEXT("zones")))
	{
		const FJ O = V->AsObject(); FSkZone z; z.City = Sk::Str(O, TEXT("city")); z.Name = Sk::Str(O, TEXT("name"));
		for (const TSharedPtr<FJsonValue>& p : O->GetArrayField(TEXT("ring"))) z.Ring.Add(FVector2D(p->AsArray()[0]->AsNumber(), p->AsArray()[1]->AsNumber()));
		const TArray<TSharedPtr<FJsonValue>>& a = O->GetArrayField(TEXT("at")); z.At = FVector2D(a[1]->AsNumber(), a[0]->AsNumber());
		Z.Add(z);
	}
	return Z;
}
FSkMeta FSkCountry::Meta(const FString& Id)
{
	const FJ C = Sk::Obj(Sk::Obj(Sk::App(), TEXT("cities")), *Id), M = Sk::Obj(C, TEXT("meta"));
	auto n = [&](const TCHAR* k) { return Sk::Num(M, k); };
	return { n(TEXT("w")), n(TEXT("h")), n(TEXT("lat0")), n(TEXT("lon0")), n(TEXT("kx")), n(TEXT("ky")), Sk::Num(C, TEXT("base")), Sk::Num(C, TEXT("exag"), 1) };
}
static bool Inside(const TArray<FVector2D>& r, const FVector2D& p)
{
	bool in = false;
	for (int32 i = 0, j = r.Num() - 1; i < r.Num(); j = i++) if ((r[i].Y > p.Y) != (r[j].Y > p.Y) && p.X < r[i].X + (p.Y - r[i].Y) * (r[j].X - r[i].X) / (r[j].Y - r[i].Y)) in = !in;
	return in;
}
bool FSkCountry::InMap(const FString& Id, const FVector2D& p) { for (const FSkZone& z : Zones()) if (z.City == Id) return Inside(z.Ring, p); return false; }
bool FSkCountry::Baked(const FString& Id) { static TMap<FString, bool> There; bool* b = There.Find(Id); if (!b) b = &There.Add(Id, FSkBake::Has(Id)); return *b; }
FString FSkCountry::MapAt(const FVector2D& p, const FString& But)
{
	for (const FSkZone& z : Zones()) if (z.City != But && Inside(z.Ring, p) && Baked(z.City)) return z.City;
	return FString();
}
FVector2D FSkCountry::LonLat(const FString& Id, double x, double z) { const FSkMeta m = Meta(Id); return FVector2D(m.lon0 + x / m.kx, m.lat0 - z / m.ky); }
bool FSkCountry::Ahead(const FString& Id, double x, double z, double Yaw, FString& Out, double& Dist)
{
	const FSkMeta m = Meta(Id); const double hw = m.w / 2, hh = m.h / 2; const FVector2D d(FMath::Sin(Yaw), -FMath::Cos(Yaw)); double t = 0;
	if (FMath::Abs(x) < hw && FMath::Abs(z) < hh)
	{
		t = 1e9;
		if (FMath::Abs(d.X) > 1e-6) t = FMath::Min(t, ((d.X > 0 ? hw : -hw) - x) / d.X);
		if (FMath::Abs(d.Y) > 1e-6) t = FMath::Min(t, ((d.Y > 0 ? hh : -hh) - z) / d.Y);
	}
	for (double s = 0; s <= t + 4000; s += 400)
	{
		const FVector2D l(m.lon0 + (x + d.X * s) / m.kx, m.lat0 - (z + d.Y * s) / m.ky);
		if (InMap(Id, l)) continue;
		const FString o = MapAt(l, Id);
		if (!o.IsEmpty()) { Out = o; Dist = s; return true; }
	}
	return false;
}
FSkPlace FSkCountry::Place(const FString& Of, const FString& Fr)
{
	const FSkMeta m = Meta(Of), f = Meta(Fr); FSkPlace p;
	p.S = FVector(f.kx / m.kx, f.Exag / m.Exag, f.ky / m.ky);
	p.O = FVector((m.lon0 - f.lon0) * f.kx, (m.Base - f.Base) * f.Exag, (f.lat0 - m.lat0) * f.ky);
	return p;
}

// ---------------------------------------------------------------- the ground round the maps
static constexpr int32 GN = 161; static constexpr double GR = 45000, SNAP = 1500;
void FSkCountryGround::Init(UWorld* W)
{
	Stage = W->SpawnActor<ASkStage>();
	UMaterialInstanceDynamic* M = Sk::Dyn(TEXT("M_Plain")); Sk::Vec(M, TEXT("Tint"), 1, 1, 1, 0); M->SetScalarParameterValue(TEXT("FarSnow"), 1);
	C = Stage->Mesh(nullptr, M, false);
	Stage->Show(false);
}
void FSkCountryGround::Frame(const FString& Id)
{
	const FSkMeta m = FSkCountry::Meta(Id); const FSkCountry& c = FSkCountry::Get();
	ax = c.kx / (m.kx * c.cell); bx = (m.lon0 - c.W) * c.kx / c.cell; az = c.ky / (m.ky * c.cell); bz = (c.N - m.lat0) * c.ky / c.cell; Base = m.Base; Ex = m.Exag;
	Again(); if (C) C->SetStaticMesh(nullptr);
}
double FSkCountryGround::Height(double x, double z) const
{
	const FSkCountry& c = FSkCountry::Get(); const double gx = ax * x + bx, gz = az * z + bz; const int32 i = FMath::FloorToInt(gx), j = FMath::FloorToInt(gz);
	return (FMath::Lerp(FMath::Lerp(c.H(i, j), c.H(i + 1, j), gx - i), FMath::Lerp(c.H(i, j + 1), c.H(i + 1, j + 1), gx - i), gz - j) - Base) * Ex;
}
void FSkCountryGround::Update(double x, double z)
{
	if (Task.IsValid())
	{
		if (!Task.IsReady()) return;
		C->SetStaticMesh(Sk::MakeMesh(Task.Get(), C->GetMaterial(0))); Task.Reset(); return;
	}
	const FVector2D a(FMath::RoundToDouble(x / SNAP) * SNAP, FMath::RoundToDouble(z / SNAP) * SNAP);
	if (a == At) return;
	At = a;
	Task = Async(EAsyncExecution::ThreadPool, [a, Hs = Holes, ax0 = ax, bx0 = bx, az0 = az, bz0 = bz, B = Base, E = Ex]
	{
		const FSkCountry& c = FSkCountry::Get(); FSkArrays A; TArray<float> Off;
		for (int32 k = 0; k < GN; k++) { const double t = k / (GN - 1.0) * 2 - 1; Off.Add(GR * (0.22 * t + 0.78 * t * FMath::Abs(t))); }
		const FVector Paper = HexV(TEXT("f2e8d8")), Snowy = HexV(TEXT("efe9e0"));
		for (int32 j = 0; j < GN; j++) for (int32 i = 0; i < GN; i++)
		{
			const double X = a.X + Off[i], Z = a.Y + Off[j], gx = FMath::Clamp(ax0 * X + bx0, 0.0, c.nx - 1.01), gz = FMath::Clamp(az0 * Z + bz0, 0.0, c.nz - 1.01);
			const int32 p = (int32)gx, q = (int32)gz;
			const double h = FMath::Lerp(FMath::Lerp(c.H(p, q), c.H(p + 1, q), gx - p), FMath::Lerp(c.H(p, q + 1), c.H(p + 1, q + 1), gx - p), gz - q);
			double y = (h - B) * E;
			for (const FBox2D& r : Hs) { const double d = FMath::Min(FMath::Min(X - r.Min.X, r.Max.X - X), FMath::Min(Z - r.Min.Y, r.Max.Y - Z)); if (d > 0) { y -= 25 + FMath::Min(400.0, d); break; } }
			const uint8 cv = c.Cover[q * c.nx + p]; FVector col = c.Pal[(cv & 127) % 8];
			if ((cv & 127) != 4) col = FMath::Lerp(col, Snowy, SStep(1900, 2500, h) * 0.7);
			if (!(cv >> 7)) col = FMath::Lerp(col, Paper, 0.45);
			A.P.Add(FVector3f(X, y, Z)); A.N.Add(FVector3f(0, 1, 0));
			const FColor k = FLinearColor(col).ToFColorSRGB(); A.C.Add(k.R | k.G << 8 | k.B << 16);
			if (i && j) A.Quad((j - 1) * GN + i - 1, (j - 1) * GN + i, j * GN + i, j * GN + i - 1);
		}
		for (int32 j = 0; j < GN; j++) for (int32 i = 0; i < GN; i++)
		{
			const FVector3f& l = A.P[j * GN + FMath::Max(i - 1, 0)], &r = A.P[j * GN + FMath::Min(i + 1, GN - 1)], &u = A.P[FMath::Max(j - 1, 0) * GN + i], &d = A.P[FMath::Min(j + 1, GN - 1) * GN + i];
			A.N[j * GN + i] = FVector3f((l.Y - r.Y) / (r.X - l.X), 1, (u.Y - d.Y) / (d.Z - u.Z)).GetSafeNormal();
		}
		return A.Make();
	});
}

// ---------------------------------------------------------------- from map to map
void FSkHop::Init(ASkApp* A) { App = A; Ground.Init(A->GetWorld()); }
void FSkHop::Begin(ASkMap* M)
{
	Map = M; bOn = true; T = 0; M->bCalm = true;
	Ground.Frame(M->Id); Cut(); Ground.Show(true);
}
void FSkHop::End()
{
	if (!bOn) return;
	bOn = false; Next.Empty(); Seen.Empty(); Ground.Show(false);
	for (auto& p : Near) p.Value->Destroy();
	Near.Empty();
	for (FSkChunk& c : Map->Chunks) Map->Show(c, true);
	Map->bCalm = false;
}
double FSkHop::Height(double x, double z) const
{
	if (FMath::Abs(x) <= Map->hw && FMath::Abs(z) <= Map->hh) return Map->Terr.At(x, z);
	for (const auto& e : Near)
	{
		const ASkMap* m = e.Value;
		if (!m->bLoaded) continue;
		const FVector p = m->At.Inverse() * FVector(x, 0, z);
		if (FMath::Abs(p.X) <= m->hw && FMath::Abs(p.Z) <= m->hh) return m->Terr.At(p.X, p.Z) * m->At.S.Y + m->At.O.Y;
	}
	return Ground.Height(x, z);
}
bool FSkHop::Open(double x, double z, double Yaw) const
{
	const FVector2D l = FSkCountry::LonLat(Map->Id, x, z); FString o; double d;
	if (!FSkCountry::InMap(Map->Id, l) && !FSkCountry::MapAt(l, Map->Id).IsEmpty()) return true;
	return FSkCountry::Ahead(Map->Id, x, z, Yaw, o, d);
}
void FSkHop::Cut()
{
	Ground.Holes = { FBox2D(FVector2D(-Map->hw, -Map->hh), FVector2D(Map->hw, Map->hh)) };
	for (const auto& e : Near) if (e.Value->bComplete) { const FSkPlace& p = e.Value->At; const FVector a = p * FVector(-e.Value->hw, 0, -e.Value->hh), b = p * FVector(e.Value->hw, 0, e.Value->hh); Ground.Holes.Add(FBox2D(FVector2D(a.X, a.Z), FVector2D(b.X, b.Z))); }
	Ground.Again();
}
/** each piece of ground belongs to one map: where two overlap, the one whose outline holds it is drawn */
void FSkHop::Claim(ASkMap* m)
{
	for (FSkChunk& c : m->Chunks)
	{
		const FVector2D q = c.Box.GetCenter(), l = FSkCountry::LonLat(m->Id, q.X, q.Y);
		if (FSkCountry::InMap(m->Id, l)) continue;
		const FString o = FSkCountry::MapAt(l, m->Id);
		ASkMap* const* n = Near.Find(o);
		m->Show(c, !(o == Map->Id || (n && (*n)->bComplete)));
	}
}
void FSkHop::Update(double Dt, const FVector& p, double Yaw)
{
	Ground.Update(p.X, p.Z);
	T -= Dt;
	const FVector2D l = FSkCountry::LonLat(Map->Id, p.X, p.Z);
	const double Now = FPlatformTime::Seconds();
	if (!FSkCountry::InMap(Map->Id, l))
	{
		const FString Here = FSkCountry::MapAt(l, Map->Id); ASkMap* const* n = Near.Find(Here);
		if (n && (*n)->bLoaded) { Enter(Here); return; }
	}
	if (T > 0) return;
	T = 0.5; Seen.Reset(); Next.Empty();
	for (const double a : { 0.0, -UE_DOUBLE_PI / 4, UE_DOUBLE_PI / 4 })
	{
		FString o; double d;
		if (!FSkCountry::Ahead(Map->Id, p.X, p.Z, Yaw + a, o, d)) continue;
		if (a == 0) Next = o;
		if (ASkMap** n = Near.Find(o)) (*n)->Stamp = Now;
		else if (d < 16000 && Near.Num() < 2)
		{
			ASkMap* m = App->GetWorld()->SpawnActor<ASkMap>();
			m->Start(o, true); m->Place(FSkCountry::Place(o, Map->Id)); m->Stamp = Now;
			Near.Add(o, m);
		}
		else Seen.AddUnique(o);
	}
	TArray<FString> Go; bool bCut = false;
	for (auto& e : Near)
	{
		ASkMap* m = e.Value;
		if (!m->bLoaded) continue;
		const FVector q = m->At.Inverse() * p; const double d = FVector2D(FMath::Max(0.0, FMath::Abs(q.X) - m->hw), FMath::Max(0.0, FMath::Abs(q.Z) - m->hh)).Size();
		const bool bStale = Now - m->Stamp > 9;
		if (d > 26000 || (bStale && d > 7000) || (bStale && Near.Num() >= 2 && Seen.Num() && d > 3000)) Go.Add(e.Key);
		else if (m->bComplete && !m->bCut) { m->bCut = true; bCut = true; }
	}
	for (const FString& g : Go) { Near[g]->Destroy(); Near.Remove(g); bCut = true; }
	if (bCut) Cut();
	Claim(Map);
	for (auto& e : Near) if (e.Value->bLoaded) Claim(e.Value);
}
void FSkHop::Enter(const FString& Id)
{
	ASkMap* m = Near[Id], *Old = Map; const FSkPlace Moved = m->At.Inverse();
	Near.Remove(Id);
	Map = m; m->bLite = false; m->bCalm = true; m->Place(FSkPlace());
	Old->bLite = true; Old->Stamp = FPlatformTime::Seconds(); Old->bCut = true; Near.Add(Old->Id, Old);
	for (auto& e : Near) e.Value->Place(FSkCountry::Place(e.Key, Id));
	Ground.Frame(Id); Cut(); T = 0;
	App->Entered(m, Moved);
}
FString FSkHop::State(const FString& Id) const
{
	if (Map && Id == Map->Id) return TEXT("current");
	if (ASkMap* const* n = Near.Find(Id)) return (*n)->bComplete ? TEXT("ready") : TEXT("downloading");
	return Seen.Contains(Id) ? TEXT("waiting") : TEXT("open");
}
double FSkHop::Progress(const FString& Id) const { ASkMap* const* n = Near.Find(Id); return n ? (*n)->Progress() : 0; }

// ---------------------------------------------------------------- the Macedonia view
FVector2D FSkCountryView::Scene(const FVector2D& LL) const { const FSkCountry& c = FSkCountry::Get(); return c.Grid(LL) * (c.cell / 20) - FVector2D(W, H) / 2; }
double FSkCountryView::Height(double x, double z) const
{
	const FSkCountry& c = FSkCountry::Get(); const double S = c.cell / 20;
	return (c.H(FMath::RoundToInt((x + W / 2) / S), FMath::RoundToInt((z + H / 2) / S)) - c.lo) * 0.13;
}
void FSkCountryView::Init(ASkApp* A)
{
	App = A; bMade = true; Stage = A->GetWorld()->SpawnActor<ASkStage>();
	FSkCountry& c = FSkCountry::Get();
	if (!c.nx) return;
	W = (c.nx - 1) * c.cell / 20; H = (c.nz - 1) * c.cell / 20;
	M = Sk::Dyn(TEXT("M_Country"));
	Sk::Vec(M, TEXT("Box"), -W / 2, -H / 2, W, H);
	if (UTexture2D* T = Sk::Picture(TEXT("zones.png"))) M->SetTextureParameterValue(TEXT("Overlay"), T);
	TArray<FColor> Z; Z.Reserve(c.Zone.Num()); for (const uint8 z : c.Zone) Z.Add(FColor(z, z, z));
	UTexture2D* T = Sk::MakeTexture(c.zw, c.zh, Z, false); T->Filter = TF_Nearest; T->UpdateResource();
	M->SetTextureParameterValue(TEXT("Zone"), T);
	Stage->Mesh(Sk::MakeMesh(c.Bake->Mesh(c.Bake->Index, TEXT("land")), M), M);
	Stage->Mesh(Sk::MakeMesh(c.Bake->Mesh(c.Bake->Index, TEXT("sides")), M), Sk::Mat(TEXT("M_PlainTwo")));
	for (const FSkZone& z : FSkCountry::Zones()) { const FVector2D q = Scene(z.At); Tags.Add(FVector(q.X, Height(q.X, q.Y) + 30, q.Y)); }
}
void FSkCountryView::Home()
{
	Target = FVector(0, 60, H * 0.02); Polar = 0.55; Az = 0; const FVector2D v = App->Viewport();
	D = FMath::Max(W * v.Y / v.X, H * 0.85) / (2 * FMath::Tan(FMath::DegreesToRadians(14.0))) * 1.04;
}
void FSkCountryView::SetHover(int32 i) { if (Hover != i) { Hover = i; if (M) M->SetScalarParameterValue(TEXT("Hover"), i + 1); } }
int32 FSkCountryView::ZoneAt(const FVector2D& P) const
{
	const FSkCountry& c = FSkCountry::Get(); FVector o, n;
	if (!App->Ray(P, o, n) || n.Y >= 0) return -1;
	double t = (360 - o.Y) / n.Y; const double e = -o.Y / n.Y;
	for (; t < e; t += 5) { const FVector p = o + n * t; if (p.Y <= Height(p.X, p.Z)) break; }
	const FVector p = o + n * t; const double u = (p.X + W / 2) / W, v = (p.Z + H / 2) / H;
	return u < 0 || v < 0 || u >= 1 || v >= 1 ? -1 : (int32)c.Zone[(int32)(v * c.zh) * c.zw + (int32)(u * c.zw)] - 1;
}
void FSkCountryView::Update()
{
	D = FMath::Clamp(D, 900.0, W * 2.6); Target.X = FMath::Clamp(Target.X, -W / 2, W / 2); Target.Z = FMath::Clamp(Target.Z, -H / 2, H / 2);
	App->Place(Target + FSkOrbit::Arm(FMath::Max(Polar, 0.02), Az) * D, Target);
}
