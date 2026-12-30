// The map camera: a point on the ground looked at from a distance, tilt and heading (three.js MapControls).
#pragma once
#include "SkData.h"
class ASkMap;

struct FSkView { FVector T = FVector::ZeroVector; double D = 620, Polar = 0.74, Az = 0.08; };

class FSkOrbit
{
public:
	FSkView V;
	ASkMap* Map = nullptr;
	bool bInvert = false;
	double Fov = 28; // vertical
	static FVector Arm(double p, double a) { return FVector(FMath::Sin(p) * FMath::Sin(a), FMath::Cos(p), FMath::Sin(p) * FMath::Cos(a)); }
	static FSkView FromJson(const FJ& J);
	FVector Eye() const { return V.T + Arm(V.Polar, V.Az) * V.D; }
	void Go(const FSkView& To, bool bNow = false);
	void Tick(double Dt);
	void Clamp();
	void Pan(double dx, double dy, double ViewH); // pixels
	void Turn(double dx, double dy);
	/** towards the ground point `At` if there is one */
	void Zoom(double f, const FVector* At = nullptr);
	bool bGoing = false;
private:
	FSkView From, To_; double K = 1, Time = 1;
};
