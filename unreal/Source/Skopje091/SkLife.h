// Everything that moves on a map by itself: cars, buses and people (in the shader), street lamps and headlights, clouds,
// birds, paragliders, the gondola, rain and snow. From src/traffic.ts, atmos.ts, sky.ts, weather.ts through the Godot port.
#pragma once
#include "SkKit.h"

class ASkMap;
class FSkLook;

struct FSkBusAt { bool bIs = false; double x = 0, z = 0, Yaw = 0, D = 0; };

class FSkLife
{
public:
	FSkLife(ASkMap* M, FSkLook* L);
	~FSkLife();
	void Update(double Dt, double Dist, const FVector& Eye, const FVector& At, bool bFar);
	void Show(bool b) { Stage->Show(b); }
	FSkBusAt NearestBus(double x, double z, double r) const;
	/** stops a random bus whose place passes Ok: it is on fire; its number, −1 if none */
	int32 HoldBus(TFunctionRef<bool(double, double)> Ok, FSkBusAt& Out, bool& bDouble);
	void ReleaseBus(int32 Key);
	int32 StartOro(double x, double z);
	void StopOro();
	void Scatter(double x, double z, double r);
	void Startle(double x, double z);
	FVector Cable(double t) const;
	bool bLive = true, bThin = false;
	TArray<FVector> Curve;
private:
	enum { CAR, SINGLE, DOUBLE, TORSO, HEAD, UMBRELLA, KINDS };
	struct FKind { int32 n = 0; TArray<float> B; UInstancedStaticMeshComponent* C = nullptr; UMaterialInstanceDynamic* M = nullptr; UInstancedStaticMeshComponent* Beam = nullptr; UMaterialInstanceDynamic* BeamM = nullptr; int32 Shown = -1; };
	struct FCloud { UStaticMeshComponent* C; FVector p, s; double ry, Speed; };
	struct FBird { FVector p; double ph; };
	struct FFlock { double cx, cz, R, h, w, a, Scare = 0, x = 0, z = 0; TArray<FBird> B; };
	struct FGlider { double cx, cz, r, w, a, h, ph; };
	struct FFled { int32 i; double v, Until; };
	bool Where(int32 k, int32 i, FVector& p, FVector2D& t) const;
	void Speed(int32 k, int32 i, double v, bool bFlip = false);
	void Push(int32 k, int32 i);
	void Hide(int32 i, bool b);
	int32 Count(int32 k) const { return bThin ? FMath::CeilToInt(K[k].n * 0.35) : K[k].n; }
	int32 People() const;
	void Limit(FKind& k, int32 n);
	ASkMap* Map; FSkLook* Look; ASkStage* Stage;
	TArray<FVector4f> Path; FKind K[KINDS];
	TArray<FCloud> Clouds; UMaterialInstanceDynamic* CloudM = nullptr;
	TArray<UPrimitiveComponent*> Lamps; UMaterialInstanceDynamic* PoolM = nullptr, *HeadM = nullptr;
	TArray<FFlock> Flocks; UInstancedStaticMeshComponent* Birds = nullptr;
	TArray<FGlider> Gliders; UInstancedStaticMeshComponent* Canopy = nullptr, *Rig = nullptr;
	TArray<UStaticMeshComponent*> Cabins; double CableLen = 1, Gt = 0;
	UStaticMeshComponent* Precip = nullptr; UMaterialInstanceDynamic* PM = nullptr;
	TSet<int32> Held; TArray<FFled> Fled;
	TArray<int32> Oro; double Ox = 0, Oz = 0; TArray<USceneComponent*> Dance;
	double Wt = 0, Pt = 0;
};
