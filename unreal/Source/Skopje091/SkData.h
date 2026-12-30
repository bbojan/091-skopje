// The baked maps (godot/tools/bake.ts): reading them and turning them into Unreal meshes, textures and instances.
// Everything in this project thinks in the web map's space: metres, x east, y up, z south; U() converts at the last moment.
#pragma once
#include "CoreMinimal.h"
#include "Dom/JsonObject.h"
#include "StaticMeshResources.h"
#include "Engine/StaticMesh.h"

class UStaticMeshComponent;
class UInstancedStaticMeshComponent;
class UMaterialInterface;
class UMaterialInstanceDynamic;
class UTexture2D;
class IFileHandle;

using FJ = TSharedPtr<FJsonObject>;

/** web metres → Unreal centimetres */
inline FVector U(const FVector& p) { return FVector(p.X, p.Z, p.Y) * 100.0; }
inline FVector U(double x, double y, double z) { return FVector(x, z, y) * 100.0; }
inline FVector UDir(const FVector& d) { return FVector(d.X, d.Z, d.Y); }
/** Unreal → web metres */
inline FVector W(const FVector& p) { return FVector(p.X, p.Z, p.Y) * 0.01; }
/** a web transform (its columns: x, y, z axis, origin) as Unreal's */
FTransform UXform(const FVector& ax, const FVector& ay, const FVector& az, const FVector& o);
inline double SStep(double a, double b, double x) { const double t = FMath::Clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3 - 2 * t); }
inline FLinearColor Hex(const FString& s) { return FLinearColor::FromSRGBColor(FColor::FromHex(s)); }
inline FVector HexV(const FString& s) { const FLinearColor c = Hex(s); return FVector(c.R, c.G, c.B); }

/** a mesh's data ready for the graphics card, made on any thread */
struct FSkMeshData
{
	TUniquePtr<FStaticMeshRenderData> Render;
	FBox Box = FBox(ForceInit); // web metres
};
struct FSkTexData { int32 Res = 0; TArray<TArray<uint8>> Mips; }; // BC1 blocks, an eighth of the plain picture
struct FSkInstances { TArray<FTransform> At; TArray<float> Colour; int32 Far = 0; };

/** arrays for a mesh, in web metres with Godot's winding; F (four numbers a corner) goes into the UVs after UV, if there is one */
struct FSkArrays
{
	TArray<FVector3f> P, N; TArray<uint32> C; TArray<FVector4f> F; TArray<FVector2f> UV; TArray<uint32> X;
	int32 V(const FVector& p, const FVector& n, const FVector2f& uv = FVector2f::ZeroVector) { N.Add(FVector3f(n)); UV.Add(uv); return P.Add(FVector3f(p)); }
	void Quad(int32 a, int32 b, int32 c, int32 d) { X.Append({ (uint32)a, (uint32)b, (uint32)c, (uint32)a, (uint32)c, (uint32)d }); }
	TSharedPtr<FSkMeshData> Make() const;
};

/** one baked folder: index.json + raw.bin */
class FSkBake
{
public:
	static TSharedPtr<FSkBake> Open(const FString& Id);
	static TSharedPtr<FSkBake> OpenAt(const FString& Dir);
	static FString Folder(const FString& Id);
	static bool Has(const FString& Id);
	FJ Index;
	TArray64<uint8> Bytes(const TArray<TSharedPtr<FJsonValue>>& Range) const;
	template <class T> TArray<T> Array(const FJ& O, const TCHAR* Key) const
	{
		TArray<T> Out;
		const TArray<TSharedPtr<FJsonValue>>* R;
		if (!O || !O->TryGetArrayField(FStringView(Key), R)) return Out;
		const TArray64<uint8> B = Bytes(*R);
		Out.SetNumUninitialized(B.Num() / sizeof(T));
		FMemory::Memcpy(Out.GetData(), B.GetData(), Out.Num() * sizeof(T));
		return Out;
	}
	/** a mesh field of an object; null data if the field is missing */
	TSharedPtr<FSkMeshData> Mesh(const FJ& O, const TCHAR* Key) const;
	TSharedPtr<FSkMeshData> Mesh(const FJ& M) const;
	TSharedPtr<FSkTexData> Texture(const FJ& T) const;
	TSharedPtr<FSkInstances> Instances(const FJ& T) const;
	static FTransform Row(const float* M);
	/** unpacks everything below V now, on this thread; each is then handed out once by Bytes */
	void Warm(const TSharedPtr<FJsonValue>& V);
private:
	TArray64<uint8> Read(const TArray<TSharedPtr<FJsonValue>>& Range) const;
	mutable FCriticalSection Lock;
	mutable TMap<int64, TArray64<uint8>> Ready;
	FString Path;
};

/** the texts, presets and zones (app.json) and the shared models */
namespace Sk
{
	FJ App();
	UStaticMesh* MakeMesh(const TSharedPtr<FSkMeshData>& D, UMaterialInterface* M);
	UTexture2D* MakeTexture(const TSharedPtr<FSkTexData>& D);
	UTexture2D* MakeTexture(int32 W, int32 H, const TArray<FColor>& Px, bool bSRGB = true);
	UTexture2D* MakeFloatTexture(int32 W, int32 H, const TArray<FVector4f>& Px);
	/** a picture of Data/Textures, with mipmaps; kept */
	UTexture2D* Picture(const FString& Name);
	FString DataDir();
	UMaterialInterface* Mat(const TCHAR* Name);
	UMaterialInstanceDynamic* Dyn(const TCHAR* Name);
	/** a shared mesh by name (vehicles, trees, walkers) */
	UStaticMesh* Geo(const FString& Name, UMaterialInterface* M = nullptr, bool bBoundless = false);
	void Vec(UMaterialInstanceDynamic* M, const TCHAR* Name, double x, double y, double z, double w);
	FVector V3(const TArray<TSharedPtr<FJsonValue>>& A);
	FVector V3(const FJ& O, const TCHAR* Key);
	double Num(const FJ& O, const TCHAR* Key, double Def = 0);
	FString Str(const FJ& O, const TCHAR* Key);
	FJ Obj(const FJ& O, const TCHAR* Key);
	FString FontPath(const TCHAR* Name);
	TSharedPtr<FSkBake> Shared();
	void Shutdown();
}
