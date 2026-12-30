// Things put together from the shared models: turns in web space, a stage to put them on, particles, saved settings.
#pragma once
#include "SkData.h"
#include "GameFramework/Actor.h"
#include "SkKit.generated.h"

/** a turn (and scale) in the web map's space: where its x, y and z axes point */
struct FSkB
{
	FVector X = FVector(1, 0, 0), Y = FVector(0, 1, 0), Z = FVector(0, 0, 1);
	static FSkB Axis(const FVector& a, double r);
	static FSkB Yaw(double r) { return Axis(FVector(0, 1, 0), r); }
	static FSkB Pitch(double r) { return Axis(FVector(1, 0, 0), r); }
	static FSkB Roll(double r) { return Axis(FVector(0, 0, 1), r); }
	/** turns by z, then x, then y (three.js "YXZ") */
	static FSkB Euler(const FVector& e) { return Yaw(e.Y) * Pitch(e.X) * Roll(e.Z); }
	/** the shortest turn from one direction to another */
	static FSkB Arc(const FVector& From, const FVector& To);
	static FSkB Scale(double x, double y, double z) { FSkB b; b.X *= x; b.Y *= y; b.Z *= z; return b; }
	FVector operator*(const FVector& v) const { return X * v.X + Y * v.Y + Z * v.Z; }
	FSkB operator*(const FSkB& b) const { FSkB r; r.X = *this * b.X; r.Y = *this * b.Y; r.Z = *this * b.Z; return r; }
	FTransform At(const FVector& o) const { return UXform(X, Y, Z, o); }
};
/** a point through a map's place in another's frame (scale and shift only) */
struct FSkPlace
{
	FVector S = FVector(1), O = FVector::ZeroVector;
	FVector operator*(const FVector& p) const { return p * S + O; }
	FSkPlace Inverse() const { FSkPlace r; r.S = FVector(1) / S; r.O = -O / S; return r; }
	FTransform To() const { return FTransform(FQuat::Identity, U(O), FVector(S.X, S.Z, S.Y)); }
};
inline double Wrap(double a) { return FMath::UnwindRadians(a); }
inline double Rnd(double a = 0, double b = 1) { return a + (b - a) * FMath::FRand(); }
inline FVector Flat(double yaw) { return FVector(FMath::Sin(yaw), 0, -FMath::Cos(yaw)); }
using FSkGround = TFunction<double(double, double)>;

struct FSkModel
{
	USceneComponent* Root = nullptr;
	TMap<FString, USceneComponent*> Named;
	FVector Base = FVector::OneVector; // the size of the root
	USceneComponent* Find(const FString& N) const { USceneComponent* const* c = Named.Find(N); return c ? *c : nullptr; }
};

/** holds components; destroying it takes them all away */
UCLASS()
class ASkStage : public AActor
{
	GENERATED_BODY()
public:
	ASkStage();
	USceneComponent* Node(USceneComponent* Parent = nullptr);
	UStaticMeshComponent* Mesh(UStaticMesh* S, UMaterialInterface* M, bool bShadow = true, USceneComponent* Parent = nullptr);
	/** n instances with Floats numbers each; they stand at the origin unless Xf is given */
	UInstancedStaticMeshComponent* Multi(UStaticMesh* S, UMaterialInterface* M, int32 n, int32 Floats, bool bShadow = false, const TArray<FTransform>* Xf = nullptr);
	FSkModel Model(const FString& Name, UTexture2D* Sign = nullptr);
	void Show(bool b) { SetActorHiddenInGame(!b); }
};

namespace SkKit
{
	void Put(USceneComponent* c, const FSkB& b, const FVector& o);
	void Vis(USceneComponent* c, bool b);
	/** plain vertex-coloured material in one colour */
	UMaterialInstanceDynamic* Plain(const FString& HexCol, bool bTwo = false);
	/** −1…1, 0…1, facing nowhere: for shaders that place it themselves; its box is boundless */
	UStaticMesh* Billboard();
	/** a flat square, 1 m, lying on the ground */
	UStaticMesh* FlatSquare();
	/** one mesh of n quads, each with four random numbers for the shader */
	UStaticMesh* Quads(int32 n, int32 Seed);
	UStaticMesh* Tube(double r0, double r1, double h, int32 n, bool bCaps);
	UStaticMesh* Ring(double r0, double r1);
	UStaticMesh* Box(double x, double y, double z);
	/** a mesh from arrays, kept from being culled if Boundless */
	UStaticMesh* From(const FSkArrays& A, bool bBoundless = false);
	/** pairs of points as thin ribbons */
	UStaticMesh* Lines(const TArray<FVector>& P, double w);
}

/** billboards moved here: place, speed, size and colour over their life */
class FSkParticles
{
public:
	void Init(ASkStage* S, int32 Cap, UMaterialInterface* M, int32 Sort);
	void Emit(const FVector& p, const FVector& v, double Life, double s0, double s1, const FVector& c0, const FVector& c1, double a = 1, double Fall = 0, double Rise = 0, double Delay = 0);
	void Step(double Dt);
	void Clear();
	int32 Num() const { return P.Num(); }
private:
	struct FP { FVector p, v, c0, c1; double Age, Life, s0, s1, a, Fall, Rise, Seed; };
	TArray<FP> P; TArray<float> Buf; int32 Cap = 0, Shown = 0;
	UInstancedStaticMeshComponent* C = nullptr;
};

/** settings and records (Saved/091.ini) */
struct FSkPrefs
{
	static bool bFrozen; // test runs save nothing
	static FString Txt(const TCHAR* K, const FString& D = FString());
	static double Num(const TCHAR* K, double D = 0);
	static bool On(const TCHAR* K, bool D = false);
	static void Put(const FString& K, const FString& V);
	static void Put(const FString& K, double V) { Put(K, FString::SanitizeFloat(V)); }
	static void PutOn(const FString& K, bool V) { Put(K, V ? TEXT("1") : TEXT("0")); }
};
