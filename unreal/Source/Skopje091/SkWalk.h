// On the ground: what stands and lies there, the ЈСП double-decker, walking as the city's person or the Шарпланинец.
// From src/walk.ts and src/drive.ts through the Godot port.
#pragma once
#include "SkKit.h"

class ASkApp;
class ASkMap;
class FSkLife;

/** outlines nobody walks through, the ways and areas with their height above the bare terrain, the roads for the bus */
class FSkSurface
{
public:
	FSkSurface(ASkMap* M);
	bool Blocked(double x, double z) const;
	/** the ground under someone's feet */
	double At(double x, double z) const;
	struct FRoad { bool bIs = false; FVector2D At, T; double hw = 0, Dist = 0; };
	FRoad Road(double x, double z, double r, bool bStreets = false) const;
	ASkMap* Map; double hw, hh;
private:
	struct FGrid { TArray<int32> s, i; };
	struct FRings { TArray<int32> s; TArray<FVector2f> p; FGrid g; };
	int32 CellOf(double x, double z) const;
	static bool In(const FRings& r, int32 Id, double x, double z);
	double Lift(double x, double z) const;
	double Cell = 32; int32 gx = 0, gz = 0;
	FRings Walls, Areas; TArray<float> Lifts, Segs; FGrid SegGrid; TArray<float> Patch; TMap<FIntPoint, int32> PatchAt;
};

class FSkDrive
{
public:
	void Init(ASkApp* A, FSkSurface* S);
	bool Start(const FVector& At, double Want);
	void Stop();
	void Update(double Dt);
	int32 Kmh() const { return FMath::RoundToInt(FMath::Abs(Speed) * 3.6); }
	bool bActive = false, bNorth = false; FVector Pos = FVector::ZeroVector; double Yaw = 0, Speed = 0, Steer = 0, Throttle = 0;
private:
	ASkApp* App = nullptr; FSkSurface* S = nullptr; FSkModel Bus; FVector Cp;
};

class FSkWalk
{
public:
	void Init(ASkApp* A, ASkMap* M, FSkLife* L, FSkSurface* S);
	void Start(const FVector& At, double Y);
	void Stop();
	void Swap();
	void SetView(bool b1st) { bFirst = b1st; Pitch = b1st ? 0 : 0.35; }
	FString Action() const;
	void Act(const FString& a);
	/** the place someone stands at: its text key and name */
	bool Info(FString& Key, FString& Name) const;
	void Update(double Dt);
	FString Label() const { return bDog ? TEXT("char.dog") : TEXT("char.") + Walker; }
	bool bActive = false, bDog = false, bFirst = false, bRun = false, bInvert = false, bNorth = false, bOro = false;
	FString Walker; FVector2D Move = FVector2D::ZeroVector, Look = FVector2D::ZeroVector;
	FVector Pos = FVector::ZeroVector; double Yaw = 0, CamYaw = 0, Bark = 0;
private:
	struct FPart { USceneComponent* c = nullptr; FVector o; void Set(const FVector& e) const { SkKit::Put(c, FSkB::Euler(e), o); } };
	struct FRig { FSkModel m; TArray<FPart> Legs, Arms; FPart Tail, Head, Film, Crank; };
	void Put(FRig& r, double x, double z, double y, double Bob = 0);
	void Anim(bool bD, double Ph, double v);
	void EndOro();
	ASkApp* App = nullptr; ASkMap* Map = nullptr; FSkLife* Life = nullptr; FSkSurface* S = nullptr;
	FRig Man, Dog; UStaticMeshComponent* Cabin = nullptr;
	double Pitch = 0.35, Speed = 0, Phase = 0, Wag = 0, Cy = 0, Cph = 0, T = 0, RideT = 0, RideDir = 0; bool bRide = false; FVector Cp, OroAt;
};
