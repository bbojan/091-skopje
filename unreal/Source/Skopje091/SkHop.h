// All of Macedonia: the country's grid, its terrain round a map while the F-15 flies, and flying from map to map; the
// Macedonia view. From src/hop.ts, src/countryground.ts and src/country.ts through the Godot port.
#pragma once
#include "SkKit.h"
#include "Async/Future.h"

class ASkApp;
class ASkMap;

struct FSkZone { FString City, Name; TArray<FVector2D> Ring; FVector2D At; }; // lon, lat
struct FSkMeta { double w, h, lat0, lon0, kx, ky, Base, Exag; };

/** the country's grid of heights and land cover, and every map's outline */
struct FSkCountry
{
	static FSkCountry& Get();
	static const TArray<FSkZone>& Zones();
	static FSkMeta Meta(const FString& Id);
	/** is this map baked (asked once) */
	static bool Baked(const FString& Id);
	static bool InMap(const FString& Id, const FVector2D& LonLat);
	static FString MapAt(const FVector2D& LonLat, const FString& But = FString());
	static FVector2D LonLat(const FString& Id, double x, double z);
	/** the map a heading leads to; false if none */
	static bool Ahead(const FString& Id, double x, double z, double Yaw, FString& Out, double& Dist);
	static FSkPlace Place(const FString& Of, const FString& Frame);

	int32 nx = 0, nz = 0, zw = 0, zh = 0; double cell = 100, W = 0, N = 0, kx = 0, ky = 0, lo = 0;
	TArray<int16> h; TArray<uint8> Cover, Zone; FVector Pal[8];
	TSharedPtr<FSkBake> Bake;
	double H(int32 i, int32 j) const { return h[FMath::Clamp(j, 0, nz - 1) * nx + FMath::Clamp(i, 0, nx - 1)]; }
	FVector2D Grid(const FVector2D& LL) const { return FVector2D((LL.X - W) * kx, (N - LL.Y) * ky) / cell; }
};

/** the 100 m terrain round the maps: finer near the plane, built on a worker, sunk below the maps that are there */
class FSkCountryGround
{
public:
	void Init(UWorld* W);
	void Frame(const FString& Id);
	double Height(double x, double z) const;
	void Update(double x, double z);
	void Show(bool b) { Stage->Show(b); }
	void Again() { At = FVector2D(1e12); }
	TArray<FBox2D> Holes;
private:
	ASkStage* Stage = nullptr; UStaticMeshComponent* C = nullptr;
	double ax = 1, bx = 0, az = 1, bz = 0, Base = 0, Ex = 1;
	FVector2D At = FVector2D(1e12);
	TFuture<TSharedPtr<FSkMeshData>> Task;
};

class FSkHop
{
public:
	void Init(ASkApp* A);
	void Begin(ASkMap* M);
	void End();
	double Height(double x, double z) const;
	bool Open(double x, double z, double Yaw) const;
	void Update(double Dt, const FVector& p, double Yaw);
	/** current, ready, downloading, waiting, open */
	FString State(const FString& Id) const;
	double Progress(const FString& Id) const;
	bool bOn = false; FString Next;
	TMap<FString, ASkMap*> Near;
	FSkCountryGround Ground;
private:
	void Cut();
	void Claim(ASkMap* M);
	void Enter(const FString& Id);
	ASkApp* App = nullptr; ASkMap* Map = nullptr; TArray<FString> Seen; double T = 0;
};

/** the Macedonia view */
class FSkCountryView
{
public:
	void Init(ASkApp* A);
	void Show(bool b) { Stage->Show(b); }
	void Home();
	void Update();
	void SetHover(int32 i);
	int32 ZoneAt(const FVector2D& Screen) const;
	double Height(double x, double z) const;
	FVector Target = FVector::ZeroVector; double D = 1000, Polar = 0.55, Az = 0; int32 Hover = -1;
	TArray<FVector> Tags; // where each zone's badge stands
	double W = 0, H = 0;
	bool bMade = false;
private:
	FVector2D Scene(const FVector2D& LL) const;
	ASkApp* App = nullptr; ASkStage* Stage = nullptr; UMaterialInstanceDynamic* M = nullptr;
};
