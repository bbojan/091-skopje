// The ring race and the firefighting with the Air Tractor's water. From src/game.ts, src/fire.ts and src/water.ts.
#pragma once
#include "SkKit.h"
#include "UObject/StrongObjectPtr.h"

class ASkMap;
class FSkLife;
class FSkLook;

class FSkRace
{
public:
	FSkRace(ASkMap* M);
	~FSkRace();
	void Reset();
	void Update(double Dt, const FVector& Plane);
	void Show(bool b) { Stage->Show(b); }
	static FString Fmt(double t) { return t > 0 ? FString::Printf(TEXT("%d:%04.1f"), (int32)(t / 60), FMath::Fmod(t, 60.0)) : TEXT("–"); }
	struct FRing { FString Name; bool bFinal; FVector p; UStaticMeshComponent* n; UMaterialInterface* M; FSkB b; };
	struct FBalloon { USceneComponent* n; FVector Home, p; double ph, Pop, Yaw; };
	TArray<FRing> Rings; TArray<FBalloon> Balloons;
	int32 Next = 0, Popped = 0; double Time = 0, Best = 0; bool bRunning = false, bFinished = false, bNewBest = false; FString Flash;
private:
	ASkMap* Map; ASkStage* Stage; UStaticMeshComponent* Beam = nullptr; UMaterialInterface* Done = nullptr; double Clock = 0, Ft = 0; TArray<TStrongObjectPtr<UMaterialInterface>> Keep;
};

struct FSkTarget { int32 Id; FVector p; double r; };
class FSkWater
{
public:
	void Init(ASkMap* M, ASkStage* S);
	void Reset();
	void Update(double Dt, const FVector& Pos, const FVector& Vel, bool bDrop, const TArray<FSkTarget>& T, TFunctionRef<void(int32)> Hit, double Spill);
	void Scoop(double Dt, const FVector& Pos, const FVector& Vel);
	void Steam(const FVector& p, double r);
	bool Falling() const { return Blobs.ContainsByPredicate([](const FBlob& b) { return !b.bSpill; }); }
	double Tank = 1; FVector Aim = FVector::ZeroVector;
private:
	struct FBlob { double t; FVector p; int32 Id; bool bSpill; };
	void Emit(int32 Kind, const FVector& p, const FVector& v, double Life, double Size, double Delay = 0);
	FBlob Land(const FVector& p, const FVector& v, const TArray<FSkTarget>& T) const;
	void Puffs(int32 n, const FVector& p, double Spread, double Rise, double Life, double Size, double Wind = 0);
	ASkMap* Map = nullptr; UInstancedStaticMeshComponent* C = nullptr; UMaterialInstanceDynamic* M = nullptr, *MarkM = nullptr; UStaticMeshComponent* Mark = nullptr;
	TArray<FBlob> Blobs; double Time = 0, Acc = 0, Drip = 0, Spray = 0, AimT = 1; int32 Cur = 0;
};

class FSkFire
{
public:
	FSkFire(ASkMap* M, FSkLife* L, FSkLook* K);
	~FSkFire();
	void Start(const FVector& Plane, double Yaw);
	void Stop();
	void Update(double Dt, const FVector& Plane, const FVector& Vel, double Yaw, bool bDrop, bool bStunt);
	bool IsWater(double x, double z) const;
	struct FSlot
	{
		int32 State = 0, Kind = 0, Mark = -1, Bus = -1; // 1 burns, 2 is out; 0 forest, 1 building, 2 bus
		double Hp = 0, Show = 0, Wet = 0, Rad = 10, Top = 0, Stop = 0; FVector p; FSkB Up;
		UStaticMeshComponent* Flames, *Smoke, *Glow; UMaterialInstanceDynamic* Fm, *Sm, *Gm;
	};
	TArray<FSlot> Slots; FSkWater Water; TFunction<void()> PutOut;
	int32 Burning() const { int32 n = 0; for (const FSlot& s : Slots) n += s.State == 1; return n; }
	bool bOn = false, bScooping = false, bOverWater = false; int32 Out = 0, Best = 0; FString Flash;
	static const TCHAR* KindName(int32 k) { static const TCHAR* n[] = { TEXT("forest"), TEXT("building"), TEXT("bus") }; return n[k]; }
private:
	bool Ignite(int32 Kind, const FVector& Plane, double Yaw, bool bFirst);
	void Spawn(const FVector& Plane, double Yaw, bool bFirst = false);
	void Hit(int32 i);
	void Off(FSlot& s);
	int32 NewMark(double x, double z);
	void Shape(const FSlot& s, double g, double o[4]) const;
	ASkMap* Map; FSkLife* Life; FSkLook* Look; ASkStage* Stage;
	int32 nx = 0, nz = 0; double Cell = 16; TArray<uint8> Cls; TArray<int32> Woods; TArray<float> Roofs;
	FVector4 Marks[6]; int32 MarkAt = 0; double Time = 0, Ft = 0, Next = 0;
};
