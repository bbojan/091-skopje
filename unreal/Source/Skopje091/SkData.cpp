#include "SkData.h"
#include "SkPack.h"
#include "Engine/Texture2D.h"
#include "HAL/PlatformFileManager.h"
#include "ImageUtils.h"
#include "HAL/FileManager.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "TextureResource.h"

namespace SkKit { void Drop(); }

FTransform UXform(const FVector& ax, const FVector& ay, const FVector& az, const FVector& o)
{
	// y and z change places on both sides, so the handedness of the matrix stays
	return FTransform(FMatrix(UDir(ax), UDir(az), UDir(ay), U(o)));
}

static FJ ReadJson(const FString& File)
{
	FString S;
	FJ O;
	if (FFileHelper::LoadFileToString(S, *File)) FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S), O);
	return O;
}

FString FSkBake::Folder(const FString& Id)
{
	const FString A = FPaths::ConvertRelativePathToFull(FPaths::ProjectDir() / TEXT("Maps") / Id);
	return IFileManager::Get().FileExists(*(A / TEXT("index.json"))) ? A : FPaths::ConvertRelativePathToFull(FPaths::ProjectDir() / TEXT("../godot/bake") / Id);
}
bool FSkBake::Has(const FString& Id) { return IFileManager::Get().FileExists(*(Folder(Id) / TEXT("index.json"))); }

TSharedPtr<FSkBake> FSkBake::Open(const FString& Id) { return OpenAt(Folder(Id)); }
TSharedPtr<FSkBake> FSkBake::OpenAt(const FString& Dir)
{
	TSharedPtr<FSkBake> B = MakeShared<FSkBake>();
	B->Index = ReadJson(Dir / TEXT("index.json"));
	B->Path = Dir / TEXT("raw.bin");
	return B->Index ? B : nullptr;
}

TArray64<uint8> FSkBake::Bytes(const TArray<TSharedPtr<FJsonValue>>& R) const
{
	if (R.Num() == 5 && R[1]->AsNumber() > 0)
	{
		FScopeLock L(&Lock); TArray64<uint8> Out;
		if (Ready.RemoveAndCopyValue((int64)R[0]->AsNumber(), Out)) return Out;
	}
	return Read(R);
}
void FSkBake::Warm(const TSharedPtr<FJsonValue>& V)
{
	if (!V) return;
	if (V->Type == EJson::Object) { for (const auto& e : V->AsObject()->Values) Warm(e.Value); return; }
	if (V->Type != EJson::Array) return;
	const TArray<TSharedPtr<FJsonValue>>& R = V->AsArray();
	if (R.Num() == 5 && R[0]->Type == EJson::Number)
	{
		if (R[1]->AsNumber() <= 0) return;
		TArray64<uint8> B = Read(R); FScopeLock L(&Lock); Ready.Add((int64)R[0]->AsNumber(), MoveTemp(B));
	}
	else for (const TSharedPtr<FJsonValue>& e : R) if (e->Type == EJson::Object) Warm(e);
}
TArray64<uint8> FSkBake::Read(const TArray<TSharedPtr<FJsonValue>>& R) const
{
	TArray64<uint8> Out;
	TUniquePtr<IFileHandle> F(FPlatformFileManager::Get().GetPlatformFile().OpenRead(*Path));
	if (!F || R.Num() < 2) return Out;
	Out.SetNumUninitialized((int64)R[1]->AsNumber());
	F->Seek((int64)R[0]->AsNumber());
	if (!F->Read(Out.GetData(), Out.Num())) Out.Reset();
	if (R.Num() < 5) return Out;
	TArray64<uint8> Full; Full.SetNumUninitialized((int64)R[3]->AsNumber()); // packed (SkPack.h)
	if (!SkPack::Decode(R[2]->AsNumber(), Out.GetData(), Out.Num(), R[4]->AsNumber(), Full)) Full.Reset();
	return Full;
}

TSharedPtr<FSkMeshData> FSkBake::Mesh(const FJ& O, const TCHAR* Key) const
{
	const FJ* M;
	return O && O->TryGetObjectField(FStringView(Key), M) ? Mesh(*M) : nullptr;
}

TSharedPtr<FSkMeshData> FSkBake::Mesh(const FJ& M) const
{
	FSkArrays A;
	A.P = Array<FVector3f>(M, TEXT("p")); A.N = Array<FVector3f>(M, TEXT("n")); A.C = Array<uint32>(M, TEXT("c"));
	A.F = Array<FVector4f>(M, TEXT("f")); A.UV = Array<FVector2f>(M, TEXT("u")); A.X = Array<uint32>(M, TEXT("x"));
	return A.Make();
}

TSharedPtr<FSkMeshData> FSkArrays::Make() const
{
	TArray<uint32> Ix = X;
	for (int32 i = 0; i + 2 < Ix.Num(); i += 3) Swap(Ix[i + 1], Ix[i + 2]); // Unreal's front faces wind the other way
	if (!P.Num() || !Ix.Num()) return nullptr;
	TSharedPtr<FSkMeshData> D = MakeShared<FSkMeshData>();
	D->Render = MakeUnique<FStaticMeshRenderData>();
	D->Render->AllocateLODResources(1);
	FStaticMeshLODResources& L = D->Render->LODResources[0];
	const int32 n = P.Num(), U0 = F.Num() && UV.Num() ? 1 : 0, NumUV = F.Num() ? 2 + U0 : 1;
	L.VertexBuffers.PositionVertexBuffer.Init(n, false);
	L.VertexBuffers.StaticMeshVertexBuffer.SetUseFullPrecisionUVs(true);
	L.VertexBuffers.StaticMeshVertexBuffer.Init(n, NumUV, false);
	L.VertexBuffers.ColorVertexBuffer.Init(n, false);
	FBox3f Box(ForceInit);
	for (int32 i = 0; i < n; i++)
	{
		const FVector3f p(P[i].X * 100, P[i].Z * 100, P[i].Y * 100);
		const FVector3f z = FVector3f(N[i].X, N[i].Z, N[i].Y).GetSafeNormal(1e-8f, FVector3f::UpVector);
		const FVector3f x = (FMath::Abs(z.Z) < 0.9f ? FVector3f::CrossProduct(FVector3f::UpVector, z) : FVector3f::CrossProduct(FVector3f(1, 0, 0), z)).GetSafeNormal();
		Box += p;
		L.VertexBuffers.PositionVertexBuffer.VertexPosition(i) = p;
		L.VertexBuffers.StaticMeshVertexBuffer.SetVertexTangents(i, x, FVector3f::CrossProduct(z, x), z);
		if (F.Num()) { L.VertexBuffers.StaticMeshVertexBuffer.SetVertexUV(i, U0, FVector2f(F[i].X, F[i].Y)); L.VertexBuffers.StaticMeshVertexBuffer.SetVertexUV(i, U0 + 1, FVector2f(F[i].Z, F[i].W)); }
		if (!F.Num() || U0) L.VertexBuffers.StaticMeshVertexBuffer.SetVertexUV(i, 0, UV.Num() ? UV[i] : FVector2f::ZeroVector);
		const uint32 c = C.Num() ? C[i] : 0xffffffffu;
		L.VertexBuffers.ColorVertexBuffer.VertexColor(i) = FColor(c & 255, c >> 8 & 255, c >> 16 & 255, c >> 24);
	}
	L.IndexBuffer.SetIndices(Ix, n > 65535 ? EIndexBufferStride::Force32Bit : EIndexBufferStride::Force16Bit);
	FStaticMeshSection& S = L.Sections.AddDefaulted_GetRef();
	S.FirstIndex = 0; S.NumTriangles = Ix.Num() / 3; S.MinVertexIndex = 0; S.MaxVertexIndex = n - 1; S.MaterialIndex = 0;
	S.bCastShadow = true; S.bEnableCollision = false;
	L.bHasColorVertexData = true;
	D->Render->ScreenSize[0].Default = 1.0f;
	D->Render->Bounds = FBoxSphereBounds(FBox(Box));
	D->Box = FBox(FVector(Box.Min.X, Box.Min.Z, Box.Min.Y) * 0.01, FVector(Box.Max.X, Box.Max.Z, Box.Max.Y) * 0.01);
	return D;
}

/** a picture as BC1 blocks: the two ends lie on the block's main axis of colour, then once fitted to the pixels (least squares) */
static TArray<uint8> Bc1(const TArray<FColor>& Px, int32 Rs)
{
	const int32 nb = FMath::Max(1, Rs / 4);
	TArray<uint8> Out; Out.SetNumUninitialized(nb * nb * 8);
	auto To565 = [](const FVector3f& c) { return uint16(FMath::Clamp(FMath::RoundToInt32(c.X * 31 / 255), 0, 31) << 11 | FMath::Clamp(FMath::RoundToInt32(c.Y * 63 / 255), 0, 63) << 5 | FMath::Clamp(FMath::RoundToInt32(c.Z * 31 / 255), 0, 31)); };
	auto From565 = [](uint16 v) { return FVector3f((v >> 11) * 255.f / 31, (v >> 5 & 63) * 255.f / 63, (v & 31) * 255.f / 31); };
	for (int32 by = 0; by < nb; by++) for (int32 bx = 0; bx < nb; bx++)
	{
		FVector3f c[16], Mean(0, 0, 0);
		for (int32 i = 0; i < 16; i++) { const FColor& q = Px[FMath::Min(by * 4 + i / 4, Rs - 1) * Rs + FMath::Min(bx * 4 + i % 4, Rs - 1)]; c[i] = FVector3f(q.R, q.G, q.B); Mean += c[i] / 16; }
		float m[6] = {}; for (const FVector3f& q : c) { const FVector3f d = q - Mean; m[0] += d.X * d.X; m[1] += d.X * d.Y; m[2] += d.X * d.Z; m[3] += d.Y * d.Y; m[4] += d.Y * d.Z; m[5] += d.Z * d.Z; }
		FVector3f Ax(1, 1, 1); for (int32 k = 0; k < 6; k++) { Ax = FVector3f(m[0] * Ax.X + m[1] * Ax.Y + m[2] * Ax.Z, m[1] * Ax.X + m[3] * Ax.Y + m[4] * Ax.Z, m[2] * Ax.X + m[4] * Ax.Y + m[5] * Ax.Z); Ax = Ax.GetSafeNormal(1e-8f, FVector3f(0.577f, 0.577f, 0.577f)); }
		float lo = 1e9f, hi = -1e9f; for (const FVector3f& q : c) { const float t = (q - Mean) | Ax; lo = FMath::Min(lo, t); hi = FMath::Max(hi, t); }
		uint16 a = To565(Mean + Ax * hi), b = To565(Mean + Ax * lo); uint32 Ix = 0;
		for (int32 Pass = 0; Pass < 2; Pass++)
		{
			if (a < b) Swap(a, b);
			const FVector3f A = From565(a), B = From565(b), D = B - A; const float l = D.SizeSquared();
			static const uint32 Code[4] = { 0, 2, 3, 1 };
			Ix = 0; float aa = 0, ab = 0, bb = 0; FVector3f ax(0, 0, 0), bz(0, 0, 0);
			if (l > 0) for (int32 i = 0; i < 16; i++)
			{
				const int32 k = FMath::Clamp(FMath::RoundToInt32(((c[i] - A) | D) / l * 3), 0, 3); const float w = k / 3.f, v = 1 - w;
				Ix |= Code[k] << (i * 2); aa += v * v; ab += v * w; bb += w * w; ax += c[i] * v; bz += c[i] * w;
			}
			const float Det = aa * bb - ab * ab;
			if (Pass || l <= 0 || Det < 1e-3f) break;
			a = To565((ax * bb - bz * ab) / Det); b = To565((bz * aa - ax * ab) / Det);
		}
		uint8* o = &Out[(by * nb + bx) * 8]; o[0] = a; o[1] = a >> 8; o[2] = b; o[3] = b >> 8; o[4] = Ix; o[5] = Ix >> 8; o[6] = Ix >> 16; o[7] = Ix >> 24;
	}
	return Out;
}

TSharedPtr<FSkTexData> FSkBake::Texture(const FJ& T) const
{
	const TArray<uint8> B = Array<uint8>(T, TEXT("d"));
	TSharedPtr<FSkTexData> D = MakeShared<FSkTexData>();
	D->Res = (int32)T->GetNumberField(TEXT("res"));
	int32 r = D->Res;
	if (B.Num() < r * r * 3) return nullptr;
	TArray<FColor> Px; Px.SetNumUninitialized(r * r);
	for (int32 i = 0; i < r * r; i++) Px[i] = FColor(B[i * 3], B[i * 3 + 1], B[i * 3 + 2]);
	D->Mips.Add(Bc1(Px, r));
	for (; r > 1; r /= 2)
	{
		const TArray<FColor>& A = Px;
		const int32 h = r / 2;
		TArray<FColor> M; M.SetNumUninitialized(h * h);
		for (int32 y = 0; y < h; y++) for (int32 x = 0; x < h; x++)
		{
			const FColor a = A[2 * y * r + 2 * x], b = A[2 * y * r + 2 * x + 1], c = A[(2 * y + 1) * r + 2 * x], d = A[(2 * y + 1) * r + 2 * x + 1];
			M[y * h + x] = FColor((a.R + b.R + c.R + d.R + 2) / 4, (a.G + b.G + c.G + d.G + 2) / 4, (a.B + b.B + c.B + d.B + 2) / 4);
		}
		D->Mips.Add(Bc1(M, h)); Px = MoveTemp(M);
	}
	return D;
}

FTransform FSkBake::Row(const float* m) // a row-major 3 × 4 matrix, as Godot's MultiMesh keeps it
{
	return UXform(FVector(m[0], m[4], m[8]), FVector(m[1], m[5], m[9]), FVector(m[2], m[6], m[10]), FVector(m[3], m[7], m[11]));
}

TSharedPtr<FSkInstances> FSkBake::Instances(const FJ& T) const
{
	const TArray<float> B = Array<float>(T, TEXT("b"));
	TSharedPtr<FSkInstances> I = MakeShared<FSkInstances>();
	const int32 n = B.Num() / 16;
	I->At.Reserve(n); I->Colour.Reserve(n * 4);
	for (int32 k = 0; k < n; k++) { I->At.Add(Row(&B[k * 16])); I->Colour.Append(&B[k * 16 + 12], 4); }
	I->Far = (int32)Sk::Num(T, TEXT("far"));
	return I;
}

// ----------------------------------------------------------------
namespace Sk
{
	static FJ GApp;
	static TSharedPtr<FSkBake> GShared;
	static TMap<FString, TStrongObjectPtr<UStaticMesh>> GGeos;

	FJ App()
	{
		if (!GApp) GApp = ReadJson(DataDir() / TEXT("app.json"));
		if (!GApp) GApp = ReadJson(FPaths::ConvertRelativePathToFull(FPaths::ProjectDir() / TEXT("../godot/data/app.json")));
		return GApp;
	}
	static TMap<FString, TStrongObjectPtr<UTexture2D>> GPics;
	FString DataDir() { return FPaths::ConvertRelativePathToFull(FPaths::ProjectDir() / TEXT("Data")); }
	TSharedPtr<FSkBake> Shared() { if (!GShared) GShared = FSkBake::Open(TEXT("shared")); return GShared; }
	void Shutdown() { SkKit::Drop(); GPics.Empty(); GGeos.Empty(); GShared = nullptr; GApp = nullptr; }

	UStaticMesh* MakeMesh(const TSharedPtr<FSkMeshData>& D, UMaterialInterface* M)
	{
		if (!D || !D->Render) return nullptr;
		UStaticMesh* S = NewObject<UStaticMesh>(GetTransientPackage(), NAME_None, RF_Transient);
		S->NeverStream = true;
		S->bAllowCPUAccess = false;
		S->SetStaticMaterials({ FStaticMaterial(M, TEXT("m")) });
		S->SetRenderData(MoveTemp(D->Render));
#if WITH_EDITOR
		FMeshSectionInfo Info; Info.bCastShadow = true; Info.bEnableCollision = false;
		S->GetSectionInfoMap().Set(0, 0, Info);
#endif
		S->InitResources();
		S->CalculateExtendedBounds();
		return S;
	}

	template <class P0> static UTexture2D* Tex(const TArray<TArray<P0>>& Mips, int32 Wd, int32 Ht, bool bSRGB)
	{
		UTexture2D* T = UTexture2D::CreateTransient(Wd, Ht, sizeof(P0) == 1 ? PF_DXT1 : PF_B8G8R8A8); // bytes: BC1 blocks
		FTexturePlatformData* P = T->GetPlatformData();
		for (int32 i = 0; i < Mips.Num(); i++)
		{
			const int32 w = FMath::Max(1, Wd >> i), h = FMath::Max(1, Ht >> i);
			FTexture2DMipMap* M;
			if (i == 0) M = &P->Mips[0];
			else { M = new FTexture2DMipMap(w, h, 1); P->Mips.Add(M); }
			M->BulkData.Lock(LOCK_READ_WRITE);
			const int64 n = Mips[i].Num() * sizeof(P0); FMemory::Memcpy(M->BulkData.Realloc(n), Mips[i].GetData(), n);
			M->BulkData.Unlock();
		}
		T->SRGB = bSRGB; T->NeverStream = true; T->AddressX = T->AddressY = TA_Clamp; T->Filter = TF_Trilinear;
		T->UpdateResource();
		return T;
	}
	UTexture2D* MakeTexture(const TSharedPtr<FSkTexData>& D) { return D ? Tex(D->Mips, D->Res, D->Res, true) : nullptr; }
	UTexture2D* MakeTexture(int32 Wd, int32 Ht, const TArray<FColor>& Px, bool bSRGB) { return Tex(TArray<TArray<FColor>>{ Px }, Wd, Ht, bSRGB); }

	UTexture2D* MakeFloatTexture(int32 Wd, int32 Ht, const TArray<FVector4f>& Px)
	{
		UTexture2D* T = UTexture2D::CreateTransient(Wd, Ht, PF_A32B32G32R32F);
		FTexture2DMipMap& M = T->GetPlatformData()->Mips[0];
		FMemory::Memcpy(M.BulkData.Lock(LOCK_READ_WRITE), Px.GetData(), (int64)Wd * Ht * 16);
		M.BulkData.Unlock();
		T->SRGB = false; T->NeverStream = true; T->Filter = TF_Nearest; T->AddressX = T->AddressY = TA_Clamp;
		T->UpdateResource();
		return T;
	}
	UTexture2D* Picture(const FString& Name)
	{
		if (TStrongObjectPtr<UTexture2D>* G = GPics.Find(Name)) return G->Get();
		FImage I;
		UTexture2D* T = nullptr;
		if (FImageUtils::LoadImage(*(DataDir() / TEXT("Textures") / Name), I))
		{
			I.ChangeFormat(ERawImageFormat::BGRA8, EGammaSpace::sRGB);
			TArray<TArray<FColor>> Mips; Mips.Add(TArray<FColor>(I.AsBGRA8()));
			for (int32 w = I.SizeX, h = I.SizeY; w > 1 && h > 1; w /= 2, h /= 2)
			{
				const TArray<FColor>& A = Mips.Last(); const int32 w2 = w / 2, h2 = h / 2;
				TArray<FColor> M; M.SetNumUninitialized(w2 * h2);
				for (int32 y = 0; y < h2; y++) for (int32 x = 0; x < w2; x++)
				{
					const FColor a = A[2 * y * w + 2 * x], b = A[2 * y * w + 2 * x + 1], c = A[(2 * y + 1) * w + 2 * x], d = A[(2 * y + 1) * w + 2 * x + 1];
					M[y * w2 + x] = FColor((a.R + b.R + c.R + d.R + 2) / 4, (a.G + b.G + c.G + d.G + 2) / 4, (a.B + b.B + c.B + d.B + 2) / 4, (a.A + b.A + c.A + d.A + 2) / 4);
				}
				Mips.Add(MoveTemp(M));
			}
			T = Tex(Mips, I.SizeX, I.SizeY, true);
		}
		GPics.Add(Name, TStrongObjectPtr<UTexture2D>(T));
		return T;
	}

	UMaterialInterface* Mat(const TCHAR* Name) { return LoadObject<UMaterialInterface>(nullptr, *FString::Printf(TEXT("/Game/Materials/%s.%s"), Name, Name)); }
	UMaterialInstanceDynamic* Dyn(const TCHAR* Name) { return UMaterialInstanceDynamic::Create(Mat(Name), GetTransientPackage()); }
	void Vec(UMaterialInstanceDynamic* M, const TCHAR* Name, double x, double y, double z, double w) { M->SetVectorParameterValue(Name, FLinearColor(x, y, z, w)); }

	UStaticMesh* Geo(const FString& Name, UMaterialInterface* M, bool bBoundless)
	{
		const FString K = bBoundless ? Name + TEXT("*") : Name; // boundless: its shader takes it elsewhere, it must not be culled
		if (TStrongObjectPtr<UStaticMesh>* G = GGeos.Find(K)) return G->Get();
		const TSharedPtr<FSkMeshData> D = Shared() ? GShared->Mesh(Obj(GShared->Index, TEXT("geos")), *Name) : nullptr;
		if (D && bBoundless) D->Render->Bounds = FBoxSphereBounds(FVector::ZeroVector, FVector(2e7), 4e7);
		UStaticMesh* S = MakeMesh(D, M ? M : Mat(TEXT("M_Plain")));
		if (S) GGeos.Add(K, TStrongObjectPtr<UStaticMesh>(S));
		return S;
	}

	FVector V3(const TArray<TSharedPtr<FJsonValue>>& A) { return A.Num() < 3 ? FVector::ZeroVector : FVector(A[0]->AsNumber(), A[1]->AsNumber(), A[2]->AsNumber()); }
	FVector V3(const FJ& O, const TCHAR* Key) { const TArray<TSharedPtr<FJsonValue>>* A; return O && O->TryGetArrayField(FStringView(Key), A) ? V3(*A) : FVector::ZeroVector; }
	double Num(const FJ& O, const TCHAR* Key, double Def) { double d; return O && O->TryGetNumberField(FStringView(Key), d) ? d : Def; }
	FString Str(const FJ& O, const TCHAR* Key) { FString s; if (O) O->TryGetStringField(FStringView(Key), s); return s; }
	FJ Obj(const FJ& O, const TCHAR* Key) { const FJ* r; return O && O->TryGetObjectField(FStringView(Key), r) ? *r : nullptr; }
	FString FontPath(const TCHAR* Name) { return FPaths::ConvertRelativePathToFull(FPaths::ProjectContentDir() / TEXT("Fonts") / Name); }
}
