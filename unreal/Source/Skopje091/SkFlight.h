// The arcade planes (the usual one, the F-15, the Air Tractor), the banner they tow, the F-15's rockets, its pilot's
// parachute. From src/flight.ts, src/rockets.ts and src/eject.ts through the Godot port.
#pragma once
#include "SkKit.h"

class ASkApp;

struct FSkInput { double Turn = 0, Climb = 0; bool bBoost = false, bSlow = false, bDrop = false, bShoot = false; };

class FSkBanner
{
public:
	void Init(ASkStage* S, const FString& City);
	void Show(double Seconds, const FVector& Tail, const FVector& Fwd, int32 Which = 0);
	void Stop() { Left = Out = 0; Set(false); }
	void Update(double Dt, const FVector& Tail, const FVector& Fwd);
	bool bOn = false; int32 Text = 0;
private:
	static constexpr int32 N = 30;
	void Set(bool b);
	FVector P[N + 1]; double Out = 0, Left = 0, Clock = 0;
	UInstancedStaticMeshComponent* Cloth[2] = {};
	UStaticMeshComponent* Rope = nullptr, *Pole = nullptr;
};

class FSkFlight
{
public:
	struct FCraft { double Speed, Boost, Turn, Floor, Max, Start, Back, Up; };
	static const FCraft PROP, JET;
	void Init(ASkApp* A, const FString& City);
	void Start(const FVector& At, double Y, double Speed0 = 0);
	void Stop();
	void SetJet(bool b);
	void SetFire(bool b);
	bool Stunt(bool bLoop, int32 Dir);
	void Celebrate();
	void Update(double Dt);
	/** moves everything into the frame of the map it has entered */
	void Shift(const FSkPlace& m) { Pos = m * Pos; Cp = m * Cp; Banner.Stop(); }
	void Park(bool b, const FVector& At);
	FVector Fwd() const { return FVector(FMath::Sin(Yaw) * FMath::Cos(Pitch), FMath::Sin(Pitch), -FMath::Cos(Yaw) * FMath::Cos(Pitch)); }
	FVector Right() const { return FVector(FMath::Cos(Yaw), 0, FMath::Sin(Yaw)); }
	double Agl() const { return Pos.Y - Ground(Pos.X, Pos.Z); }
	int32 Kmh() const { return FMath::RoundToInt(Speed * 3.6); }
	double Sonic() const { return SonicT > 0 ? FMath::Max(0.0, 1 - SonicT / 0.9) : 0; }
	double Burner() const { return FMath::Clamp((Speed - Craft.Speed) / (Craft.Boost - Craft.Speed), 0.0, 1.0); }
	FVector On(const FVector& p) const { return Body * p + Pos; } // a point of the plane

	FSkGround Ground; TFunction<bool(double, double)> EdgeOpen;
	double hw = 0, hh = 0;
	FSkInput In; FCraft Craft = PROP; FSkB Body;
	FVector Pos = FVector::ZeroVector, Cp = FVector::ZeroVector;
	double Yaw = 0, Pitch = 0, Bank = 0, Speed = 55, FloorNow = 38, FloorWant = 38;
	bool bActive = false, bJet = false, bFire = false, bInvert = true, bBoosting = false, bDropping = false, bShooting = false, bSonicNew = false, bKickNew = false;
	int32 StuntKind = 0; // 1 roll, 2 loop
	FString Warn;
	bool bAim = false, bFalling = false; double AimY = 0;
	FSkBanner Banner;
	USceneComponent* Plane = nullptr;
	void Flames(bool b);
private:
	void Craftwork(double Dt, double Ds);
	void Models();
	ASkApp* App = nullptr;
	FSkModel Cessna, Tractor, Eagle;
	double StuntA = 0, Low = 0, Clock = 0, Spin = 0, SonicT = 0, KickT = 0, KAim = 0, KDrop = 0, Side = 0, Swing = 0; int32 StuntDir = 1; bool bWas = false;
	FSkB PropBase[2]; FVector PropAt[2]; TArray<TPair<USceneComponent*, FVector>> Fl; UMaterialInstanceDynamic* Cone = nullptr;
};

class FSkRockets
{
public:
	void Init(ASkStage* S);
	void Blast(const FVector& At);
	void Contrail(int32 Key, const FVector& a, const FVector& b);
	void Update(double Dt, bool bFire, const FVector& Pos, const FVector& Fwd, const FVector& Right, double Speed);
	bool Busy() const { return List.Num() + Puffs.Num() + Glows.Num() + Softs.Num() > 0; }
	void Clear();
	FSkGround Ground;
	bool bLaunched = false; TArray<FVector> Booms;
private:
	struct FRocket { USceneComponent* n; FVector p, v; double Age = 0, Trail = 0; };
	void Explode(const FVector& At);
	ASkStage* Stage = nullptr;
	FSkParticles Puffs, Glows, Softs;
	TArray<FRocket> List; TArray<USceneComponent*> Free; double Cool = 0, Left[2] = {};
};

class FSkEject
{
public:
	void Init(ASkApp* A);
	void Start(const FVector& p, const FVector& v, double y);
	void Stop();
	/** true once landed */
	bool Update(double Dt, double SteerX, double SteerY);
	double Agl() const { return Pos.Y - Ground(Pos.X, Pos.Z); }
	FSkGround Ground;
	bool bActive = false; FVector Pos = FVector::ZeroVector; double Yaw = 0;
private:
	ASkApp* App = nullptr; ASkStage* Stage = nullptr; FSkModel M;
	double T = 0; FVector Vel, Sp, Sv, Cp; bool bFell = false;
};
