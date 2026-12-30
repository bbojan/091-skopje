#include "SkLook.h"
#include "Components/DirectionalLightComponent.h"
#include "Engine/DirectionalLight.h"
#include "Engine/PostProcessVolume.h"
#include "Engine/World.h"
#include "Materials/MaterialParameterCollection.h"
#include "Materials/MaterialParameterCollectionInstance.h"

static FSkTime Preset(const FString& N)
{
	const FJ P = Sk::Obj(Sk::Obj(Sk::App(), TEXT("times")), *N);
	FSkTime t;
	t.Dir = Sk::V3(P, TEXT("sunDir")).GetSafeNormal();
	t.Sun = HexV(Sk::Str(P, TEXT("sun"))); t.Sky = HexV(Sk::Str(P, TEXT("sky"))); t.Gnd = HexV(Sk::Str(P, TEXT("gnd")));
	t.Paper = HexV(Sk::Str(P, TEXT("paper"))); t.Haze = HexV(Sk::Str(P, TEXT("haze"))); t.Ink = HexV(Sk::Str(P, TEXT("ink")));
	t.Grade = Sk::V3(P, TEXT("grade")); t.SunI = Sk::Num(P, TEXT("sunI")); t.HemiI = Sk::Num(P, TEXT("hemiI")); t.Night = Sk::Num(P, TEXT("night"));
	return t;
}
static FSkWx WeatherOf(const FString& N)
{
	const FJ P = Sk::Obj(Sk::Obj(Sk::App(), TEXT("weather")), *N);
	auto n = [&](const TCHAR* k) { return Sk::Num(P, k); };
	return { n(TEXT("sun")), n(TEXT("sky")), n(TEXT("grey")), n(TEXT("sat")), n(TEXT("haze")), n(TEXT("clouds")), n(TEXT("rain")), n(TEXT("snowfall")), n(TEXT("snow")), n(TEXT("snowLine")), HexV(Sk::Str(P, TEXT("overcast"))) };
}
static FVector SeasonOf(const FString& N) { return FVector(N == TEXT("autumn"), N == TEXT("winter"), N == TEXT("spring")); }

void FSkLook::Init(UWorld* World)
{
	for (FLinearColor& c : V) c = FLinearColor(0, 0, 0, 0);
	if (UMaterialParameterCollection* C = LoadObject<UMaterialParameterCollection>(nullptr, TEXT("/Game/Materials/MPC_Look.MPC_Look"))) Mpc = World->GetParameterCollectionInstance(C);
	ADirectionalLight* L = World->SpawnActor<ADirectionalLight>();
	Sun = L;
	UDirectionalLightComponent* D = Cast<UDirectionalLightComponent>(L->GetLightComponent());
	D->SetMobility(EComponentMobility::Movable);
	D->DynamicShadowCascades = 2; D->CascadeDistributionExponent = 2.5f; D->CascadeTransitionFraction = 0.1f; D->ShadowDistanceFadeoutFraction = 0.12f;
	D->SetShadowBias(0.35f); D->SetShadowSlopeBias(0.5f); D->LightSourceAngle = 0; D->SetSpecularScale(0); D->bUsedAsAtmosphereSunLight_DEPRECATED = false;
	APostProcessVolume* P = World->SpawnActor<APostProcessVolume>();
	P->bUnbound = true;
	FPostProcessSettings& S = P->Settings;
	S.bOverride_AutoExposureMethod = true; S.AutoExposureMethod = AEM_Manual;
	S.bOverride_AutoExposureApplyPhysicalCameraExposure = true; S.AutoExposureApplyPhysicalCameraExposure = 0;
	S.bOverride_VignetteIntensity = true; S.VignetteIntensity = 0;
	S.bOverride_BloomIntensity = true; S.BloomIntensity = 0;
	S.bOverride_AmbientOcclusionIntensity = true; S.AmbientOcclusionIntensity = 0;
	S.AddBlendable(Sk::Mat(TEXT("M_Ink")), 1);
	S.AddBlendable(Sk::Mat(TEXT("M_Out")), 1);
	Now = Preset(Time); Wx = WeatherOf(Weather); Tint = SeasonOf(Season);
	Apply();
}

void FSkLook::Set(int32 i, const FVector& p, double w)
{
	const FLinearColor c(p.X, p.Y, p.Z, w);
	if (V[i] == c || !Mpc.IsValid()) return;
	V[i] = c;
	Mpc->SetVectorParameterValue(*FString::Printf(TEXT("V%d"), i), c);
}

FVector FSkLook::Grey(const FVector& c, double k) const
{
	if (k == 0) return c;
	const FVector L(0.2126, 0.7152, 0.0722);
	return FMath::Lerp(c, Wx.Overcast * ((c | L) / FMath::Max(Wx.Overcast | L, 1e-6)), k);
}

void FSkLook::Apply()
{
	Paper = Grey(Now.Paper, Wx.Grey); Haze = Grey(Now.Haze, Wx.Grey);
	if (Sun.IsValid())
	{
		const FVector c = Grey(Now.Sun, Wx.Grey * 0.6);
		Sun->GetLightComponent()->SetLightColor(FLinearColor(c));
		Sun->GetLightComponent()->SetIntensity(Now.SunI * Wx.Sun);
		Set(17, c * Now.SunI * Wx.Sun / PI, 0);
		Sun->SetActorRotation(UDir(-Now.Dir).Rotation());
	}
	Set(0, Grey(Now.Sky, Wx.Grey) * Now.HemiI * Wx.Sky / PI, Now.Night);
	Set(1, Now.Gnd * Now.HemiI * Wx.Sky / PI, Wx.Rain);
	Set(2, Now.Dir, Wx.Snow);
	Set(3, Haze, Wx.SnowLine);
	Set(4, Tint, V[4].A);
	Set(5, FVector(Clock, V[5].G, 1.12 * Wx.Sat), 0.3 + 0.6 * Wx.Haze);
	Set(12, Paper, bInk ? 1 : 0);
	Set(13, Haze, bLow ? 0 : 1);
	Set(14, Now.Ink, bLow ? 0 : CloudShade * (1 - Now.Night) * (1 - 0.5 * Wx.Grey));
	Set(15, Now.Grade, V[15].A > 0 ? V[15].A : 1);
	const double h = bHazeOwn ? 1 : 1 - 1.2 * Wx.Haze;
	Set(16, FVector(HazeRange.X * h, HazeRange.Y * h, 0), 0);
}

void FSkLook::SetTime(const FString& N, bool bNow) { Time = N; A0 = Now; A1 = Preset(N); Ta = 0; if (bNow) { Now = A1; Ta = 1; Apply(); } }
void FSkLook::SetWeather(const FString& N, bool bNow) { Weather = N; W0 = Wx; W1 = WeatherOf(N); Tw = 0; if (bNow) { Wx = W1; Tw = 1; Apply(); } }
void FSkLook::SetSeason(const FString& N, bool bNow) { Season = N; S0 = Tint; S1 = SeasonOf(N); Ts = 0; if (bNow) { Tint = S1; Ts = 1; Apply(); } }

void FSkLook::Tick(double Dt)
{
	Clock += Dt;
	Set(5, FVector(Clock, V[5].G, V[5].B), V[5].A);
	if (Ta >= 1 && Tw >= 1 && Ts >= 1) return;
	if (Ta < 1)
	{
		Ta = FMath::Min(1.0, Ta + Dt / 1.4); const double e = SStep(0, 1, Ta);
#define M(f) Now.f = FMath::Lerp(A0.f, A1.f, e)
		M(Dir); M(Sun); M(Sky); M(Gnd); M(Paper); M(Haze); M(Ink); M(Grade); M(SunI); M(HemiI); M(Night);
#undef M
		Now.Dir.Normalize();
	}
	if (Tw < 1)
	{
		Tw = FMath::Min(1.0, Tw + Dt / 1.4); const double e = SStep(0, 1, Tw);
#define M(f) Wx.f = FMath::Lerp(W0.f, W1.f, e)
		M(Sun); M(Sky); M(Grey); M(Sat); M(Haze); M(Clouds); M(Rain); M(Snowfall); M(Snow); M(SnowLine); M(Overcast);
#undef M
		if (W0.Snow == 0) Wx.SnowLine = W1.SnowLine; else if (W1.Snow == 0) Wx.SnowLine = W0.SnowLine;
	}
	if (Ts < 1) { Ts = FMath::Min(1.0, Ts + Dt / 1.4); Tint = FMath::Lerp(S0, S1, SStep(0, 1, Ts)); }
	Apply();
}

void FSkLook::ShadowTo(double m)
{
	if (!Sun.IsValid() || FMath::Abs(m - Shadow) < Shadow * 0.02) return;
	Shadow = m;
	Cast<UDirectionalLightComponent>(Sun->GetLightComponent())->SetDynamicShadowDistanceMovableLight(m * 100);
}
