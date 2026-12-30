#include "SkWalk.h"
#include "SkApp.h"
#include "SkLife.h"
#include "SkMap.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/Texture2D.h"

// ---------------------------------------------------------------- the surface
FSkSurface::FSkSurface(ASkMap* M) : Map(M), hw(M->hw), hh(M->hh)
{
	const FSkBake& B = *M->Bake; const FJ W0 = Sk::Obj(B.Index, TEXT("walk"));
	Cell = Sk::Num(W0, TEXT("cell"), 32); gx = Sk::Num(W0, TEXT("gx")); gz = Sk::Num(W0, TEXT("gz"));
	auto Grid = [&](const FJ& o) { FGrid g; const FJ q = Sk::Obj(o, TEXT("grid")); g.s = B.Array<int32>(q, TEXT("s")); g.i = B.Array<int32>(q, TEXT("i")); return g; };
	auto Rings = [&](const TCHAR* k) { FRings r; const FJ o = Sk::Obj(W0, k); r.s = B.Array<int32>(o, TEXT("s")); r.p = B.Array<FVector2f>(o, TEXT("p")); r.g = Grid(o); return r; };
	Walls = Rings(TEXT("walls")); Areas = Rings(TEXT("areas")); Lifts = B.Array<float>(Sk::Obj(W0, TEXT("areas")), TEXT("lift"));
	Segs = B.Array<float>(Sk::Obj(W0, TEXT("segs")), TEXT("d")); SegGrid = Grid(Sk::Obj(W0, TEXT("segs")));
	const TArray<TSharedPtr<FJsonValue>>* P;
	if (W0 && W0->TryGetArrayField(TEXT("patches"), P)) for (const TSharedPtr<FJsonValue>& V : *P)
	{
		const TArray<FVector2f> xy = B.Array<FVector2f>(V->AsObject(), TEXT("xy")); const int32 o = Patch.Num();
		Patch.Append(B.Array<float>(V->AsObject(), TEXT("h")));
		for (int32 i = 0; i < xy.Num(); i++) PatchAt.Add(FIntPoint(FMath::FloorToInt((xy[i].X + hw) / 8), FMath::FloorToInt((xy[i].Y + hh) / 8)), o + i * 81);
	}
}
int32 FSkSurface::CellOf(double x, double z) const { const int32 i = FMath::FloorToInt((x + hw) / Cell), j = FMath::FloorToInt((z + hh) / Cell); return i < 0 || j < 0 || i >= gx || j >= gz ? -1 : j * gx + i; }
bool FSkSurface::In(const FRings& r, int32 Id, double x, double z)
{
	bool in = false; const int32 a = r.s[Id], b = r.s[Id + 1];
	for (int32 i = a, j = b - 1; i < b; j = i++) { const FVector2f& c = r.p[i], &q = r.p[j]; if ((c.Y > z) != (q.Y > z) && x < (q.X - c.X) * (z - c.Y) / (q.Y - c.Y) + c.X) in = !in; }
	return in;
}
bool FSkSurface::Blocked(double x, double z) const
{
	const int32 c = CellOf(x, z);
	if (c < 0 || c + 1 >= Walls.g.s.Num()) return false;
	for (int32 k = Walls.g.s[c]; k < Walls.g.s[c + 1]; k++) if (In(Walls, Walls.g.i[k], x, z)) return true;
	return false;
}
double FSkSurface::Lift(double x, double z) const
{
	const int32 c = CellOf(x, z); double l = 0; const FVector2D p(x, z);
	if (c < 0) return l;
	if (c + 1 < SegGrid.s.Num()) for (int32 k = SegGrid.s[c]; k < SegGrid.s[c + 1]; k++)
	{
		const float* d = &Segs[SegGrid.i[k] * 8]; const double r = FMath::Sqrt(FMath::PointDistToSegmentSquared(FVector(x, z, 0), FVector(d[0], d[1], 0), FVector(d[2], d[3], 0)));
		if (r < d[4]) l = FMath::Max(l, (double)d[5]); else if (r < d[6]) l = FMath::Max(l, 0.9);
	}
	if (c + 1 < Areas.g.s.Num()) for (int32 k = Areas.g.s[c]; k < Areas.g.s[c + 1]; k++) { const int32 i = Areas.g.i[k]; if (Lifts[i] > l && In(Areas, i, x, z)) l = Lifts[i]; }
	return l;
}
double FSkSurface::At(double x, double z) const
{
	double h = Map->Terr.At(x, z) + Lift(x, z); const FIntPoint c(FMath::FloorToInt((x + hw) / 8), FMath::FloorToInt((z + hh) / 8));
	if (const int32* o = PatchAt.Find(c)) h = FMath::Max(h, (double)Patch[*o + FMath::Clamp(FMath::RoundToInt(z + hh - c.Y * 8), 0, 8) * 9 + FMath::Clamp(FMath::RoundToInt(x + hw - c.X * 8), 0, 8)]);
	return h + 0.02;
}
FSkSurface::FRoad FSkSurface::Road(double x, double z, double r, bool bStreets) const
{
	FRoad o; double bd = r; const int32 n = FMath::CeilToInt(r / Cell), ci = FMath::FloorToInt((x + hw) / Cell), cj = FMath::FloorToInt((z + hh) / Cell); const FVector2D p(x, z);
	for (int32 q = 0; q <= n; q++)
	{
		if (o.bIs && (q - 1) * Cell > bd) break;
		for (int32 j = FMath::Max(0, cj - q); j <= FMath::Min(gz - 1, cj + q); j++) for (int32 i = FMath::Max(0, ci - q); i <= FMath::Min(gx - 1, ci + q); i++)
		{
			if (FMath::Max(FMath::Abs(i - ci), FMath::Abs(j - cj)) != q) continue;
			const int32 c = j * gx + i;
			for (int32 k = SegGrid.s[c]; k < SegGrid.s[c + 1]; k++)
			{
				const float* d = &Segs[SegGrid.i[k] * 8];
				if (d[7] == 0 || (bStreets && d[7] < 2)) continue;
				const FVector2D a(d[0], d[1]), b(d[2], d[3]), m = FMath::ClosestPointOnSegment2D(p, a, b); const double e = FVector2D::Distance(p, m);
				if (e < bd) { bd = e; o.bIs = true; o.At = m; o.T = (b - a).GetSafeNormal(); o.hw = d[4]; o.Dist = e; }
			}
		}
	}
	return o;
}

// ---------------------------------------------------------------- the bus
void FSkDrive::Init(ASkApp* A, FSkSurface* Sf) { App = A; S = Sf; Bus = A->MapStage->Model(TEXT("busbig"), Sk::Picture(TEXT("bus.png"))); SkKit::Vis(Bus.Root, false); }
bool FSkDrive::Start(const FVector& At, double Want)
{
	const FSkSurface::FRoad r = S->Road(At.X, At.Z, 900, true);
	if (!r.bIs) return false;
	Yaw = FMath::Atan2(r.T.X, -r.T.Y); if (FMath::Cos(Yaw - Want) < 0) Yaw += PI;
	bActive = true; Speed = 0; bNorth = false; SkKit::Vis(Bus.Root, true);
	Pos = FVector(r.At.X, S->Map->Terr.At(r.At.X, r.At.Y) + 1, r.At.Y);
	Update(0);
	return true;
}
void FSkDrive::Stop() { bActive = false; SkKit::Vis(Bus.Root, false); }
void FSkDrive::Update(double Dt)
{
	Dt = FMath::Min(Dt, 0.05);
	const double st = FMath::Clamp(Steer, -1.0, 1.0), th = FMath::Clamp(Throttle, -1.0, 1.0); const FSkTerr& t = S->Map->Terr;
	if (th > 0) Speed += 4.5 * th * Dt * (Speed < 0 ? 2 : 1); else if (th < 0) Speed += (Speed > 0.2 ? 9.0 : 2.7) * th * Dt; else Speed -= FMath::Clamp(Speed, -0.6 * Dt, 0.6 * Dt);
	Speed = FMath::Clamp(Speed, -5.0, 19.5);
	if (st) bNorth = false;
	if (bNorth) { Yaw = Wrap(Yaw) * FMath::Exp(-Dt * 4); if (FMath::Abs(Yaw) < 0.003) { Yaw = 0; bNorth = false; } }
	Yaw += st * 0.75 * Dt * FMath::Min(1.0, FMath::Abs(Speed) / 4) * (Speed < 0 ? -1 : 1);
	FVector2D f(FMath::Sin(Yaw), -FMath::Cos(Yaw)); const FVector2D Was(Pos.X, Pos.Z); FVector2D p = Was + f * Speed * Dt;
	const FSkSurface::FRoad r = S->Road(p.X, p.Y, 60);
	if (r.bIs)
	{
		const double Al = FMath::Max(0.5, r.hw + 0.6 - 1.3);
		if (r.Dist > Al)
		{
			p = r.At + (p - r.At) * Al / r.Dist;
			double Ry = FMath::Atan2(r.T.X, -r.T.Y); if (FMath::Cos(Ry - Yaw) < 0) Ry += PI;
			Yaw += Wrap(Ry - Yaw) * FMath::Min(1.0, Dt * 2.5);
			if (Dt > 0) { const double a = ((p - Was) | f) / Dt; if (FMath::Abs(a) < FMath::Abs(Speed)) Speed = a; }
		}
	}
	p.X = FMath::Clamp(p.X, -S->hw + 20, S->hw - 20); p.Y = FMath::Clamp(p.Y, -S->hh + 20, S->hh - 20);
	Pos = FVector(p.X, t.At(p.X, p.Y) + 1, p.Y); f = FVector2D(FMath::Sin(Yaw), -FMath::Cos(Yaw));
	const double a = t.At(p.X + f.X * 4, p.Y + f.Y * 4), b = t.At(p.X - f.X * 4, p.Y - f.Y * 4);
	SkKit::Put(Bus.Root, FSkB::Yaw(PI / 2 - Yaw) * FSkB::Roll(FMath::Atan2(a - b, 8)), Pos);
	FVector Want(p.X - f.X * 42, Pos.Y + 16, p.Y - f.Y * 42); Want.Y = FMath::Max(Want.Y, t.At(Want.X, Want.Z) + 8);
	Cp = Dt == 0 ? Want : FMath::Lerp(Cp, Want, 1 - FMath::Exp(-Dt * 3));
	App->Place(Cp, Pos + FVector(f.X * 16, 2, f.Y * 16));
}

// ---------------------------------------------------------------- on foot
static const struct { double Walk, Run, Eye, Head, Dist; } WS[2] = { { 3.2, 8, 2.106, 2.21, 7 }, { 4, 12, 1.04, 1.17, 5 } };
void FSkWalk::Init(ASkApp* A, ASkMap* M, FSkLife* L, FSkSurface* Sf)
{
	App = A; Map = M; Life = L; S = Sf;
	const FJ C = Sk::Obj(Sk::Obj(Sk::App(), TEXT("cities")), *M->Id); bool bDark = false; C->TryGetBoolField(TEXT("dark"), bDark); Walker = Sk::Str(C, TEXT("walker"));
	auto Make = [&](FRig& r, const FString& n)
	{
		r.m = A->MapStage->Model(n); SkKit::Vis(r.m.Root, false);
		auto P = [&](const FString& k) { FPart p; p.c = r.m.Find(k); if (p.c) p.o = W(p.c->GetRelativeLocation()); return p; };
		for (int32 i = 0; i < 4; i++) { const FPart p = P(FString::Printf(TEXT("leg%d"), i)); if (p.c) r.Legs.Add(p); }
		for (int32 i = 0; i < 2; i++) { const FPart p = P(FString::Printf(TEXT("arm%d"), i)); if (p.c) r.Arms.Add(p); }
		r.Tail = P(TEXT("tail")); r.Head = P(TEXT("righead")); r.Film = P(TEXT("filmcam")); r.Crank = P(TEXT("crank"));
	};
	Make(Man, TEXT("walker_") + Walker); Make(Dog, bDark ? TEXT("dog_dark") : TEXT("dog"));
	Cabin = A->MapStage->Mesh(SkKit::Box(2.6, 2.4, 2.6), SkKit::Plain(TEXT("d8322a"))); SkKit::Vis(Cabin, false);
}
void FSkWalk::Start(const FVector& At, double y)
{
	double x = At.X, z = At.Z;
	for (double r = 0; r < 200 && S->Blocked(x, z);) { r += 4; x = At.X + FMath::Cos(r) * r; z = At.Z + FMath::Sin(r) * r; }
	Pos = FVector(x, S->At(x, z), z); bActive = true; Yaw = CamYaw = y; Speed = 0; bRide = bOro = bNorth = false; Pitch = bFirst ? 0 : 0.35; Move = Look = FVector2D::ZeroVector;
	Cp = FVector(x - FMath::Sin(y) * 2.5, 0, z + FMath::Cos(y) * 2.5);
	Update(0);
}
void FSkWalk::Stop() { bActive = false; EndOro(); bRide = false; SkKit::Vis(Cabin, false); SkKit::Vis(Man.m.Root, false); SkKit::Vis(Dog.m.Root, false); }
void FSkWalk::EndOro() { if (bOro) { Life->StopOro(); bOro = false; } }
void FSkWalk::Swap()
{
	EndOro();
	const FVector p = Pos; const double y = Yaw; Pos = FVector(Cp.X, S->At(Cp.X, Cp.Z), Cp.Z); Yaw = Cy; Cp = p; Cy = y; bDog = !bDog;
}
FString FSkWalk::Action() const
{
	if (bRide) return FString();
	if (App->HasBuses() && Life->NearestBus(Pos.X, Pos.Z, 12).bIs) return TEXT("bus");
	if (FVector2D(App->PlaneSpot.X - Pos.X, App->PlaneSpot.Y - Pos.Z).Size() < 18) return TEXT("plane");
	if (Life->Curve.Num())
	{
		FVector a = Life->Cable(0), b = Life->Cable(1); if (a.Y > b.Y) ::Swap(a, b);
		if (FVector2D(a.X - Pos.X, a.Z - Pos.Z).Size() < 30) return TEXT("gondolaUp");
		if (FVector2D(b.X - Pos.X, b.Z - Pos.Z).Size() < 30) return TEXT("gondolaDown");
	}
	if (bDog) return TEXT("bark");
	if (Walker == TEXT("manaki")) return bOro ? TEXT("filmStop") : TEXT("film");
	return bOro ? TEXT("oroStop") : TEXT("oro");
}
void FSkWalk::Act(const FString& a)
{
	if (a == TEXT("oro") || a == TEXT("film")) { const FVector f = Flat(Yaw) * (a == TEXT("film") ? 7 : 0); if (Life->StartOro(Pos.X + f.X, Pos.Z + f.Z)) { bOro = true; OroAt = Pos; } }
	else if (a == TEXT("oroStop") || a == TEXT("filmStop")) EndOro();
	else if (a == TEXT("bark")) { Life->Scatter(Pos.X, Pos.Z, 30); Life->Startle(Pos.X, Pos.Z); Bark = 1.2; Wag = 2; }
	else if (a.StartsWith(TEXT("gondola")))
	{
		const bool bUp = a == TEXT("gondolaUp"), bLow = Life->Cable(0).Y < Life->Cable(1).Y;
		RideT = bUp == bLow ? 0 : 1; RideDir = bUp == bLow ? 1 : -1; bRide = true; SkKit::Vis(Cabin, true);
	}
}
bool FSkWalk::Info(FString& Key, FString& Name) const
{
	double bd = 1e9; const TArray<TSharedPtr<FJsonValue>>* L;
	if (Map->Bake->Index->TryGetArrayField(TEXT("spots"), L)) for (const TSharedPtr<FJsonValue>& V : *L)
	{
		const FJ e = V->AsObject(); const double d = FVector2D(Sk::Num(e, TEXT("x")) - Pos.X, Sk::Num(e, TEXT("z")) - Pos.Z).Size();
		if (d < Sk::Num(e, TEXT("r")) && d < bd) { bd = d; Key = Sk::Str(e, TEXT("key")); Name = Sk::Str(e, TEXT("name")); }
	}
	return bd < 1e9;
}
void FSkWalk::Put(FRig& r, double x, double z, double y, double Bob) { SkKit::Put(r.m.Root, FSkB::Yaw(PI / 2 - y) * FSkB::Scale(r.m.Base.X, r.m.Base.Y, r.m.Base.Z), FVector(x, S->At(x, z) + Bob, z)); }
void FSkWalk::Anim(bool bD, double Ph, double v)
{
	FRig& r = bD ? Dog : Man; const double Sw = FMath::Min(1.0, v / 3) * 0.6 * FMath::Sin(Ph);
	for (int32 i = 0; i < r.Legs.Num(); i++) r.Legs[i].Set(FVector(0, 0, (i == 0 || i == 3 ? 1 : -1) * Sw));
	for (int32 i = 0; i < r.Arms.Num(); i++) r.Arms[i].Set(FVector(0, 0, (i ? 1 : -1) * Sw * 0.8));
	if (r.Tail.c) r.Tail.Set(FVector(FMath::Sin(T * (Wag > 0 ? 22 : 6.2)) * (Wag > 0 ? 0.6 : 0.2), 0, 0));
	if (bD && r.Head.c) r.Head.Set(FVector(0, 0, Bark > 0 ? FMath::Sin(Bark * 18) * 0.15 : 0));
}
void FSkWalk::Update(double Dt)
{
	Dt = FMath::Min(Dt, 0.05); T += Dt; Wag = FMath::Max(0.0, Wag - Dt); Bark = FMath::Max(0.0, Bark - Dt);
	CamYaw += Look.X * 0.0028; if (Look.X) bNorth = false;
	if (bNorth) { CamYaw = Wrap(CamYaw) * FMath::Exp(-Dt * 9); if (FMath::Abs(CamYaw) < 0.003) { CamYaw = 0; bNorth = false; } }
	Pitch = FMath::Clamp(Pitch + Look.Y * 0.0028 * (bInvert ? -1 : 1), bFirst ? -1.2 : -0.15, 1.25); Look = FVector2D::ZeroVector;
	const auto& w = WS[bDog], &ow = WS[!bDog]; FRig& Me = bDog ? Dog : Man, &Other = bDog ? Man : Dog; const bool bMk = Walker == TEXT("manaki");
	if (bRide)
	{
		RideT = FMath::Clamp(RideT + RideDir * Dt / 30, 0.0, 1.0); const FVector p = Life->Cable(RideT);
		SkKit::Put(Cabin, FSkB(), p - FVector(0, 3.4, 0)); Pos = p - FVector(0, 4.55, 0);
		SkKit::Put(Me.m.Root, FSkB::Yaw(PI / 2 - Yaw) * FSkB::Scale(Me.m.Base.X, Me.m.Base.Y, Me.m.Base.Z), Pos);
		if (RideT == (RideDir > 0 ? 1 : 0)) { Pos = FVector(p.X + 6, S->At(p.X + 6, p.Z + 6), p.Z + 6); bRide = false; SkKit::Vis(Cabin, false); }
	}
	else
	{
		const double ln = FMath::Min(1.0, Move.Size()); const FVector2D f(FMath::Sin(CamYaw), -FMath::Cos(CamYaw)); FVector2D d = f * Move.Y + FVector2D(-f.Y, f.X) * Move.X;
		Speed += (ln * (bRun ? w.Run : w.Walk) - Speed) * FMath::Min(1.0, Dt * 8);
		if (ln > 0.05)
		{
			Yaw += Wrap(FMath::Atan2(d.X, -d.Y) - Yaw) * FMath::Min(1.0, Dt * 10); d = d.GetSafeNormal() * Speed * Dt;
			const double nx = Pos.X + d.X, nz = Pos.Z + d.Y, bx = FMath::Sign(d.X) * 0.9, bz = FMath::Sign(d.Y) * 0.9; // the body stops before the wall, not in it
			if (!S->Blocked(nx + bx, nz + bz)) { Pos.X = nx; Pos.Z = nz; } else if (!S->Blocked(nx + bx, Pos.Z)) Pos.X = nx; else if (!S->Blocked(Pos.X, nz + bz)) Pos.Z = nz;
		}
		if (bFirst) Yaw = CamYaw;
		Pos.X = FMath::Clamp(Pos.X, -S->hw + 10, S->hw - 10); Pos.Z = FMath::Clamp(Pos.Z, -S->hh + 10, S->hh - 10); Pos.Y = S->At(Pos.X, Pos.Z);
		Phase += Speed * Dt * (bDog ? 2.6 : 2.2);
		if (bOro && FVector2D(OroAt.X - Pos.X, OroAt.Z - Pos.Z).Size() > (bMk ? 3 : 14)) EndOro();
		const bool bDance = bOro && Speed < 0.3 && !bMk;
		Put(Me, Pos.X, Pos.Z, Yaw + (bDance ? FMath::Sin(T * 3.3) * 0.6 : 0), bDance ? FMath::Abs(FMath::Sin(T * 6.2)) * 0.15 : 0);
		Anim(bDog, bDance ? T * 8.3 : Phase, bDance ? 3 : Speed);
	}
	if (bMk && Man.Film.c && Man.Arms.Num() > 1)
	{
		if (bOro && Speed < 0.3 && !bDog)
		{
			SkKit::Put(Man.Film.c, FSkB(), FVector(0.62, 1.32, 0.05)); Man.Crank.Set(FVector(0, 0, -T * 4 * PI));
			Man.Arms[1].Set(FVector(FMath::Cos(T * 4 * PI) * 0.12, 0, 1.15 + FMath::Sin(T * 4 * PI) * 0.12)); Man.Arms[0].Set(FVector(0, 0, 0.15));
		}
		else { SkKit::Put(Man.Film.c, FSkB::Euler(FVector(0.15, 0, 1.15)), FVector(-0.02, 1.66, 0.2)); Man.Arms[1].Set(FVector(0, 0, 2.6)); }
	}
	// the companion, a couple of metres behind
	FVector2D b(Pos.X - FMath::Sin(Yaw) * 2.6 - Cp.X, Pos.Z + FMath::Cos(Yaw) * 2.6 - Cp.Z); const double cd = b.Size(), cs = cd > 25 ? cd : cd > 0.6 ? FMath::Min(cd * 2.2, ow.Run) : 0;
	if (cs > 0) { b = b / cd * cs * Dt; Cp.X += b.X; Cp.Z += b.Y; if (Dt > 0) Cy = FMath::Atan2(b.X, -b.Y); }
	Cph += cs * Dt * 2.4;
	SkKit::Vis(Other.m.Root, bActive && !bRide); Put(Other, Cp.X, Cp.Z, Cy); Anim(!bDog, Cph, cs);
	SkKit::Vis(Me.m.Root, bActive && !bFirst);
	const FVector Dir(FMath::Sin(CamYaw) * FMath::Cos(Pitch), -FMath::Sin(Pitch), -FMath::Cos(CamYaw) * FMath::Cos(Pitch));
	if (bFirst) { const FVector e = Pos + FVector(0, w.Eye, 0); App->Place(e, e + Dir); return; }
	const FVector t = Pos + FVector(0, w.Head, 0); FVector c = t - Dir * w.Dist * (bRide ? 2.2 : 1) + FVector(0, 1, 0); c.Y = FMath::Max(c.Y, Map->Terr.At(c.X, c.Z) + 0.6);
	App->Place(c, t);
}
