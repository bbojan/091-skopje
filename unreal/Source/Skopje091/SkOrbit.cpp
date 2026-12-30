#include "SkOrbit.h"
#include "SkMap.h"

FSkView FSkOrbit::FromJson(const FJ& J)
{
	FSkView v; v.T = Sk::V3(J, TEXT("t")); v.D = Sk::Num(J, TEXT("d"), 620); v.Polar = Sk::Num(J, TEXT("polar"), 0.74); v.Az = Sk::Num(J, TEXT("az"));
	return v;
}
void FSkOrbit::Go(const FSkView& To, bool bNow)
{
	if (bNow) { V = To; bGoing = false; return; }
	From = V; To_ = To;
	To_.Az = V.Az + FMath::UnwindRadians(To.Az - V.Az);
	K = 0; bGoing = true;
	Time = FMath::Clamp(0.9 + FVector::Dist(V.T, To.T) / 9000 + FMath::Abs(FMath::Loge(To.D / V.D)) * 0.25, 1.0, 2.6);
}
void FSkOrbit::Clamp()
{
	if (!Map || !Map->bLoaded) return;
	V.T.X = FMath::Clamp(V.T.X, -Map->hw, Map->hw); V.T.Z = FMath::Clamp(V.T.Z, -Map->hh, Map->hh);
}
void FSkOrbit::Tick(double Dt)
{
	const bool bMap = Map && Map->bLoaded;
	if (bGoing)
	{
		K = FMath::Min(1.0, K + Dt / Time);
		const double e = SStep(0, 1, K);
		V.T = FMath::Lerp(From.T, To_.T, e); V.D = FMath::Exp(FMath::Lerp(FMath::Loge(From.D), FMath::Loge(To_.D), e));
		V.Polar = FMath::Lerp(From.Polar, To_.Polar, e); V.Az = FMath::Lerp(From.Az, To_.Az, e);
		if (K >= 1) bGoing = false;
	}
	else if (bMap) { Clamp(); V.T.Y = FMath::Lerp(V.T.Y, Map->Terr.At(V.T.X, V.T.Z), FMath::Min(1.0, Dt * 6)); }
	if (bMap)
	{
		const FVector p = Eye(); const double g = Map->Terr.At(p.X, p.Z) + 3;
		if (p.Y < g) V.Polar = FMath::Max(0.05, V.Polar - FMath::Min(0.05, (g - p.Y) / V.D));
	}
}
void FSkOrbit::Pan(double dx, double dy, double H)
{
	bGoing = false;
	const double k = 2 * V.D * FMath::Tan(FMath::DegreesToRadians(Fov) / 2) / H;
	V.T += FVector(FMath::Cos(V.Az), 0, -FMath::Sin(V.Az)) * -dx * k + FVector(FMath::Sin(V.Az), 0, FMath::Cos(V.Az)) * -dy * k;
	Clamp();
}
void FSkOrbit::Turn(double dx, double dy)
{
	bGoing = false;
	V.Az = FMath::UnwindRadians(V.Az - dx * 0.005);
	V.Polar = FMath::Clamp(V.Polar - dy * 0.004 * (bInvert ? -1 : 1), 0.02, 1.48);
}
void FSkOrbit::Zoom(double f, const FVector* At)
{
	bGoing = false;
	const double nd = FMath::Clamp(V.D * f, 60.0, 26000.0);
	if (At && FVector::Dist(*At, V.T) < V.D * 4) V.T = nd < V.D ? FMath::Lerp(*At, V.T, nd / V.D) : FMath::Lerp(V.T, *At, 1 - nd / V.D);
	V.D = nd;
	Clamp();
}
