// Light, colours and the ink pass; blends between times of day, weather and seasons (src/sky.ts, applyTime in main.ts).
#pragma once
#include "SkData.h"

class ADirectionalLight;
class APostProcessVolume;
class UMaterialParameterCollectionInstance;

struct FSkTime { FVector Dir, Sun, Sky, Gnd, Paper, Haze, Ink, Grade; double SunI = 0, HemiI = 0, Night = 0; };
struct FSkWx { double Sun = 1, Sky = 1, Grey = 0, Sat = 1, Haze = 0, Clouds = 0, Rain = 0, Snowfall = 0, Snow = 0, SnowLine = -1000; FVector Overcast; };

class FSkLook
{
public:
	void Init(UWorld* W);
	void SetTime(const FString& N, bool bNow = false);
	void SetWeather(const FString& N, bool bNow = false);
	void SetSeason(const FString& N, bool bNow = false);
	void Tick(double Dt);
	/** shadows as sharp as the view needs: d = the camera's distance to what it looks at */
	void Fit(double d) { ShadowTo(FMath::Clamp(d * 2.3, 500.0, 15000.0)); }
	void ShadowTo(double Metres);
	void Set(int32 i, const FVector& xyz, double w);
	void SetW(int32 i, double w) { Set(i, FVector(V[i].R, V[i].G, V[i].B), w); }
	void Apply();
	FString Time = TEXT("day"), Weather = TEXT("clear"), Season = TEXT("summer");
	FSkTime Now; FSkWx Wx; FVector Tint = FVector::ZeroVector; // autumn, winter, spring
	FVector Paper, Haze; // as drawn
	double Clock = 0;
	bool bLow = false, bInk = true;
	FVector2D HazeRange = FVector2D(4000, 26000);
	double CloudShade = 0.62; // the clouds' shadows
	bool bHazeOwn = false; // the country view sets its own range
private:
	FVector Grey(const FVector& c, double k) const;
	FLinearColor V[60];
	TWeakObjectPtr<UMaterialParameterCollectionInstance> Mpc;
	TWeakObjectPtr<ADirectionalLight> Sun;
	FSkTime A0, A1; FSkWx W0, W1; FVector S0, S1;
	double Ta = 1, Tw = 1, Ts = 1, Shadow = 0;
};
