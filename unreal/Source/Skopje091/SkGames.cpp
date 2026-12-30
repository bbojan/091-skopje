#include "SkGames.h"
#include "SkLife.h"
#include "SkLook.h"
#include "SkMap.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/Texture2D.h"
#include "Materials/MaterialInstanceDynamic.h"

// ---------------------------------------------------------------- the ring race
static constexpr double RR = 26;
FSkRace::FSkRace(ASkMap* M) : Map(M)
{
	Stage = M->GetWorld()->SpawnActor<ASkStage>();
	Best = FSkPrefs::Num(*(TEXT("bestRace.") + M->Id));
	UMaterialInstanceDynamic* G = Sk::Dyn(TEXT("M_Glass")); G->SetScalarParameterValue(TEXT("OwnAlpha"), 0); const FVector c = HexV(TEXT("b9b2a8")); Sk::Vec(G, TEXT("Tint"), c.X, c.Y, c.Z, 0.35); Done = G; Keep.Emplace(G);
	const TArray<TSharedPtr<FJsonValue>>& R = M->Bake->Index->GetArrayField(TEXT("route"));
	for (const TSharedPtr<FJsonValue>& V : R) { FRing r; r.Name = Sk::Str(V->AsObject(), TEXT("name")); r.bFinal = false; V->AsObject()->TryGetBoolField(TEXT("final"), r.bFinal); r.p = Sk::V3(V->AsObject(), TEXT("p")); Rings.Add(r); }
	for (int32 i = 0; i < Rings.Num(); i++)
	{
		FRing& r = Rings[i];
		UMaterialInstanceDynamic* D = Sk::Dyn(TEXT("M_Glass")); D->SetScalarParameterValue(TEXT("OwnAlpha"), 0);
		const FVector t = HexV(i % 2 ? TEXT("d8322a") : TEXT("f7d83c")), g = HexV(i % 2 ? TEXT("5a0d08") : TEXT("7a5d00"));
		Sk::Vec(D, TEXT("Tint"), t.X, t.Y, t.Z, 1); Sk::Vec(D, TEXT("Glow"), g.X, g.Y, g.Z, 0);
		FVector d = Rings[FMath::Min(i + 1, Rings.Num() - 1)].p - Rings[FMath::Max(i - 1, 0)].p; d.Y = 0;
		if (d.Size() > 0.1) r.b = FSkB::Yaw(FMath::Atan2(-d.X, -d.Z));
		r.M = D; Keep.Emplace(D); r.n = Stage->Mesh(Sk::Geo(TEXT("ring")), D); SkKit::Put(r.n, r.b, r.p);
	}
	UMaterialInstanceDynamic* B = Sk::Dyn(TEXT("M_Add")); const FVector b = HexV(TEXT("ffe27a")) * 0.22; Sk::Vec(B, TEXT("Colour"), b.X, b.Y, b.Z, 1);
	Beam = Stage->Mesh(SkKit::Tube(RR * 0.9, RR * 0.55, 1, 24, false), B, false);
	UMaterialInstanceDynamic* T = Sk::Dyn(TEXT("M_Textured")); T->SetScalarParameterValue(TEXT("FlipV"), 1); if (UTexture2D* P = Sk::Picture(TEXT("balloon.png"))) T->SetTextureParameterValue(TEXT("Tex"), P);
	FRandomStream r(91);
	if (Rings.Num() > 1) for (int32 i = 0; i < 30; i++)
	{
		const int32 k = i % (Rings.Num() - 1);
		FVector p = FMath::Lerp(Rings[k].p, Rings[k + 1].p, 0.2 + r.FRand() * 0.6) + FVector((r.FRand() - 0.5) * 260, (r.FRand() - 0.3) * 60, (r.FRand() - 0.5) * 260);
		p.Y = FMath::Max(p.Y, M->Terr.At(p.X, p.Z) + 45);
		USceneComponent* g = Stage->Node();
		Stage->Mesh(Sk::Geo(TEXT("balloon")), T, true, g); Stage->Mesh(Sk::Geo(TEXT("balloon_knot")), SkKit::Plain(TEXT("d8322a")), true, g); Stage->Mesh(Sk::Geo(TEXT("balloon_string")), SkKit::Plain(TEXT("4b3428")), false, g);
		Balloons.Add({ g, p, p, r.FRand() * 2 * PI, -1, 0 });
	}
	Reset();
}
FSkRace::~FSkRace() { if (IsValid(Stage)) Stage->Destroy(); }
void FSkRace::Reset()
{
	Next = Popped = 0; Time = 0; bRunning = bFinished = bNewBest = false; Flash.Empty();
	for (FRing& r : Rings) { r.n->SetMaterial(0, r.M); SkKit::Put(r.n, r.b, r.p); }
	for (FBalloon& b : Balloons) { b.Pop = -1; SkKit::Vis(b.n, true); }
}
void FSkRace::Update(double Dt, const FVector& Plane)
{
	Clock += Dt; if (bRunning) Time += Dt;
	if (Ft > 0 && (Ft -= Dt) <= 0) Flash.Empty();
	if (!bFinished && Rings.IsValidIndex(Next))
	{
		FRing& r = Rings[Next]; const double g = Map->Terr.At(r.p.X, r.p.Z), s = 1 + FMath::Sin(Clock * 4) * 0.06;
		SkKit::Put(r.n, r.b * FSkB::Scale(s, s, s), r.p);
		SkKit::Vis(Beam, true); SkKit::Put(Beam, FSkB::Scale(1, r.p.Y + 900 - g, 1), FVector(r.p.X, (g + r.p.Y + 900) / 2, r.p.Z));
		if (FVector::Dist(Plane, r.p) < RR * 1.15)
		{
			SkKit::Put(r.n, r.b, r.p); r.n->SetMaterial(0, Done);
			if (Next == 0) bRunning = true;
			Next++; Ft = 2; Flash = Next >= Rings.Num() ? FString() : TEXT("✓ ") + r.Name;
			if (Next >= Rings.Num())
			{
				bFinished = true; bRunning = false; SkKit::Vis(Beam, false); bNewBest = Best == 0 || Time < Best;
				if (bNewBest) { Best = Time; FSkPrefs::Put(TEXT("bestRace.") + Map->Id, Best); }
			}
		}
	}
	for (FBalloon& b : Balloons)
	{
		if (b.Pop >= 1) continue;
		double s = 1;
		if (b.Pop >= 0) { b.Pop = FMath::Min(1.0, b.Pop + Dt * 5); s = 1 + b.Pop * 0.8; if (b.Pop >= 1) SkKit::Vis(b.n, false); }
		else { b.p.Y = b.Home.Y + FMath::Sin(Clock * 1.2 + b.ph) * 2.5; b.Yaw += Dt * 0.4; if (FVector::Dist(Plane, b.p) < 20) { b.Pop = 0; Popped++; Flash = TEXT("🎈 091!"); Ft = 1.2; } }
		SkKit::Put(b.n, FSkB::Yaw(b.Yaw) * FSkB::Scale(s, s, s), b.p);
	}
}

// ---------------------------------------------------------------- the water
static constexpr double WK = 0.16, WG = 11.5; static constexpr int32 WCAP = 2600;
void FSkWater::Init(ASkMap* Mp, ASkStage* S)
{
	Map = Mp; M = Sk::Dyn(TEXT("M_Water")); C = S->Multi(SkKit::Billboard(), M, WCAP, 10); C->SetTranslucentSortPriority(7);
	MarkM = Sk::Dyn(TEXT("M_Overlay")); Mark = S->Mesh(SkKit::Ring(10.5, 12.5), MarkM, false); Mark->SetTranslucentSortPriority(8);
	Reset();
}
void FSkWater::Emit(int32 Kind, const FVector& p, const FVector& v, double Life, double Size, double Delay)
{
	const float d[10] = { (float)p.X, (float)p.Y, (float)p.Z, (float)Kind, (float)v.X, (float)v.Y, (float)v.Z, (float)Size, (float)(Time + Delay), (float)Life };
	C->SetCustomData(Cur, TConstArrayView<float>(d, 10), true); Cur = (Cur + 1) % WCAP;
}
void FSkWater::Reset()
{
	Tank = 1; Time = 0; Blobs.Empty(); SkKit::Vis(Mark, false);
	TArray<float> Z; Z.SetNumZeroed(WCAP * 10); for (int32 i = 0; i < WCAP; i++) Z[i * 10 + 9] = 1e-4f;
	C->SetCustomData(0, WCAP - 1, TConstArrayView<float>(Z), true);
}
FSkWater::FBlob FSkWater::Land(const FVector& p, const FVector& v, const TArray<FSkTarget>& T) const
{
	FVector q = p; const double vt = -WG / WK;
	for (int32 k = 1; k <= 120; k++)
	{
		const double a = k * 0.07, e = (1 - FMath::Exp(-WK * a)) / WK;
		q = FVector(p.X + v.X * e, p.Y + vt * a + (v.Y - vt) * e, p.Z + v.Z * e);
		for (const FSkTarget& t : T) if (q.Y <= t.p.Y + 1.5 && q.Y > t.p.Y - 14 && FVector2D(q.X - t.p.X, q.Z - t.p.Z).SizeSquared() < t.r * t.r) return { a, q, t.Id, false };
		const double g = Map->Terr.At(q.X, q.Z);
		if (q.Y <= g) return { a, FVector(q.X, g, q.Z), -1, false };
	}
	return { 8.4, q, -1, false };
}
void FSkWater::Puffs(int32 n, const FVector& p, double Spread, double Rise, double Life, double Size, double Wind)
{
	for (int32 i = 0; i < n; i++)
	{
		const double a = Rnd(0, 2 * PI), s = Spread * Rnd(0.3, 1); const FVector d(FMath::Cos(a) * s, 0, FMath::Sin(a) * s);
		Emit(1, p + d * 0.3 + FVector(0, Rnd(0, 1.5), 0), d + FVector(Wind, Rise * Rnd(0.6, 1.4), 0), Life * Rnd(0.7, 1.3), Size * Rnd(0.7, 1.3), Rnd(0, 0.15));
	}
}
void FSkWater::Steam(const FVector& p, double r) { for (int32 i = 0; i < 26; i++) { const double a = Rnd(0, 2 * PI), d = FMath::Sqrt(Rnd()) * r; Puffs(1, p + FVector(FMath::Cos(a) * d, 0, FMath::Sin(a) * d), 3, 13, 3.4, 4 + r * 0.22, 4); } }
static FVector Jit(double a, double b) { return FVector(Rnd(-0.5, 0.5) * a, Rnd(-0.5, 0.5) * b, Rnd(-0.5, 0.5) * a); }
void FSkWater::Update(double Dt, const FVector& Pos, const FVector& Vel, bool bDrop, const TArray<FSkTarget>& T, TFunctionRef<void(int32)> OnHit, double Spill)
{
	Time += Dt; M->SetScalarParameterValue(TEXT("T"), Time);
	const FVector a = Pos - FVector(0, 2.4, 0), b = Vel * 0.94 - FVector(0, 5, 0); const double Rate = bDrop ? 1 : Spill;
	if (Rate > 0 && Tank > 0)
	{
		Acc += Dt * Rate;
		while (Acc >= 0.04 && Tank > 0)
		{
			Acc -= 0.04; Tank = FMath::Max(0.0, Tank - 0.04 / 2.6);
			FBlob h = Land(a, b, T); const double Fly = h.t; h.t += Time; h.bSpill = !bDrop; Blobs.Add(h);
			for (int32 i = 0; i < (bDrop ? 8 : 4); i++) Emit(0, a + Jit(1.6, 0), b + Jit(7, 5), Fly * Rnd(0.94, 1.04), Rnd(0.8, 1.4), Rnd(0, 0.04));
		}
	}
	else Acc = 0;
	if (!bDrop && Spill > 0 && Tank > 0) for (Drip += Dt; Drip >= 0.025; Drip -= 0.025) Emit(0, a + Jit(2.4, 0) + FVector(0, 1.5, 0), b + Jit(12, 6) + FVector(0, 5, 0), FMath::Max(0.6, AimT) * Rnd(0.9, 1), Rnd(1.5, 2.6));
	for (int32 i = Blobs.Num() - 1; i >= 0; i--)
	{
		const FBlob h = Blobs[i];
		if (h.t > Time) continue;
		Blobs.RemoveAt(i); Puffs(2, h.p, 6, 4, 0.9, 2.4);
		if (h.Id >= 0) { Puffs(2, h.p, 3, 12, 2.4, 4.6, 3); OnHit(h.Id); }
	}
	const FBlob L = Land(a, b, T); Aim = L.p; AimT = L.t;
	SkKit::Vis(Mark, Tank > 0 && (bDrop || T.ContainsByPredicate([&](const FSkTarget& t) { return FVector2D(t.p.X - Pos.X, t.p.Z - Pos.Z).Size() < 650; })));
	const FVector c = HexV(L.Id >= 0 ? TEXT("f7d83c") : TEXT("ffffff")); Sk::Vec(MarkM, TEXT("Colour"), c.X, c.Y, c.Z, 0.7);
	const double s = L.Id >= 0 ? 1.15 + FMath::Sin(Time * 9) * 0.1 : 1; SkKit::Put(Mark, FSkB::Scale(s, 1, s), Aim + FVector(0, 1, 0));
}
void FSkWater::Scoop(double Dt, const FVector& Pos, const FVector& Vel)
{
	Tank = FMath::Min(1.0, Tank + Dt / 2.4);
	const FVector o = FVector(-Vel.Z, 0, Vel.X) / FMath::Max(1.0, FVector2D(Vel.X, Vel.Z).Size()); const double y = Map->Terr.At(Pos.X, Pos.Z) + 0.6;
	for (Spray += Dt; Spray >= 0.03; Spray -= 0.03) for (int32 k = -1; k <= 1; k += 2) Emit(1, FVector(Pos.X, y, Pos.Z) + o * k * 2.7, FVector(Vel.X * 0.25, Rnd(6, 11), Vel.Z * 0.25) + o * k * 5, Rnd(0.9, 1.4), Rnd(1.5, 2.4));
}

// ---------------------------------------------------------------- the fires
static const struct { double Hp0, Grow, Tough, Pad, W; } FK[3] = { { 0.35, 1 / 85.0, 0.8, 9, 0.45 }, { 0.4, 0.01, 0.55, 12, 0.35 }, { 0.6, 1 / 220.0, 0.3, 12, 0.2 } };
FSkFire::FSkFire(ASkMap* M, FSkLife* L, FSkLook* K) : Map(M), Life(L), Look(K)
{
	Stage = M->GetWorld()->SpawnActor<ASkStage>(); Best = FSkPrefs::Num(TEXT("bestFire"));
	const FJ F = Sk::Obj(M->Bake->Index, TEXT("fire"));
	Cell = Sk::Num(F, TEXT("cell"), 16); nx = Sk::Num(F, TEXT("nx")); nz = Sk::Num(F, TEXT("nz"));
	Cls = M->Bake->Array<uint8>(F, TEXT("cls")); Woods = M->Bake->Array<int32>(F, TEXT("woods")); Roofs = M->Bake->Array<float>(F, TEXT("roofs"));
	for (int32 i = 0; i < 5; i++)
	{
		FSlot s; s.Fm = Sk::Dyn(TEXT("M_Fire")); s.Sm = Sk::Dyn(TEXT("M_Smoke")); s.Gm = Sk::Dyn(TEXT("M_Glow"));
		const FVector g = HexV(TEXT("ff8a2c")); Sk::Vec(s.Gm, TEXT("Colour"), g.X, g.Y, g.Z, 1);
		s.Smoke = Stage->Mesh(SkKit::Quads(52, 100 + i), s.Sm, false); s.Smoke->SetTranslucentSortPriority(5);
		s.Flames = Stage->Mesh(SkKit::Quads(64, 200 + i), s.Fm, false); s.Flames->SetTranslucentSortPriority(6);
		s.Glow = Stage->Mesh(SkKit::FlatSquare(), s.Gm, false);
		for (UStaticMeshComponent* c : { s.Smoke, s.Flames, s.Glow }) SkKit::Vis(c, false);
		Slots.Add(s);
	}
	for (FVector4& m : Marks) m = FVector4(0, 0, 0, 0);
	Water.Init(M, Stage); Stage->Show(false);
}
FSkFire::~FSkFire() { Stop(); if (IsValid(Stage)) Stage->Destroy(); }
bool FSkFire::IsWater(double x, double z) const
{
	const int32 i = (x + Map->hw) / Cell, j = (z + Map->hh) / Cell;
	if (i < 1 || j < 1 || i >= nx - 1 || j >= nz - 1) return false;
	const int32 k = j * nx + i;
	return Cls[k] == 2 || Cls[k - 1] == 2 || Cls[k + 1] == 2 || Cls[k - nx] == 2 || Cls[k + nx] == 2;
}
void FSkFire::Shape(const FSlot& s, double g, double o[4]) const
{
	if (s.Kind == 0) { o[0] = 9 + 21 * g; o[1] = 13 + 17 * g; o[2] = 150 + 230 * g; o[3] = 0.75 + 0.45 * g; }
	else if (s.Kind == 1) { o[0] = s.Rad * (0.55 + 0.45 * g); o[1] = 8 + 11 * g; o[2] = 130 + 200 * g; o[3] = 0.65 + 0.4 * g; }
	else { o[0] = 3.4; o[1] = 5 + 3.5 * g; o[2] = 80 + 60 * g; o[3] = 0.42; }
}
void FSkFire::Off(FSlot& s)
{
	s.State = 0; for (UStaticMeshComponent* c : { s.Smoke, s.Flames, s.Glow }) SkKit::Vis(c, false);
	if (s.Bus >= 0) { Life->ReleaseBus(s.Bus); s.Bus = -1; }
}
int32 FSkFire::NewMark(double x, double z)
{
	for (int32 k = 0; k < 6; k++)
	{
		const int32 i = (MarkAt + k) % 6;
		if (Slots.ContainsByPredicate([&](const FSlot& s) { return s.State == 1 && s.Mark == i; })) continue;
		MarkAt = (i + 1) % 6; Marks[i] = FVector4(x, z, 1, 0); return i;
	}
	return -1;
}
bool FSkFire::Ignite(int32 Kind, const FVector& P, double Yaw, bool bFirst)
{
	const FVector2D Fw(FMath::Sin(Yaw), -FMath::Cos(Yaw));
	auto Ok = [&](double x, double z)
	{
		if (FMath::Abs(x) > Map->hw - 750 || FMath::Abs(z) > Map->hh - 750) return false;
		const FVector2D d(x - P.X, z - P.Z); const double l = d.Size();
		if (bFirst ? l < 1100 || l > 2600 || (d | Fw) / l < 0.8 : l < 900 || l > 5500) return false;
		for (const FSlot& s : Slots) if (s.State == 1 && FVector2D(s.p.X - x, s.p.Z - z).Size() < 1000) return false;
		return true;
	};
	double x = 0, z = 0, Top = 0, Rad = 10, Tall = 0; int32 Bus = -1; bool bFound = false;
	if (Kind == 2) { FSkBusAt b; bool bD = false; Bus = Life->HoldBus(Ok, b, bD); if (Bus >= 0) { x = b.x; z = b.z; Tall = bD ? 5.4 : 4; bFound = true; } }
	else for (int32 k = 0; k < 400 && !bFound; k++)
	{
		if (Kind == 0) { if (!Woods.Num()) break; const int32 c = Woods[FMath::RandHelper(Woods.Num())]; x = -Map->hw + (c % nx + 0.5) * Cell; z = -Map->hh + (c / nx + 0.5) * Cell; }
		else { if (!Roofs.Num()) break; const int32 o = FMath::RandHelper(Roofs.Num() / 4) * 4; x = Roofs[o]; z = Roofs[o + 1]; Top = Roofs[o + 2]; Rad = Roofs[o + 3]; }
		bFound = Ok(x, z);
	}
	if (!bFound) return false;
	FSlot* s = Slots.FindByPredicate([](const FSlot& q) { return q.State == 0; });
	if (!s) for (FSlot& q : Slots) if (q.State == 2 && (!s || q.Stop < s->Stop)) s = &q;
	if (!s) { if (Bus >= 0) Life->ReleaseBus(Bus); return false; }
	Off(*s);
	const double g = Map->Terr.At(x, z);
	s->Kind = Kind; s->Rad = Rad; s->Bus = Bus; s->Hp = FK[Kind].Hp0; s->Show = s->Wet = 0; s->Mark = Kind == 1 ? -1 : NewMark(x, z); s->State = 1;
	s->p = FVector(x, Kind == 0 ? g + 4 : Kind == 1 ? Top - 0.6 : g + Tall - 1.6, z); s->Top = Kind == 0 ? g + 9 : Kind == 1 ? Top : g + Tall;
	const FVector2D Sl = Kind == 0 ? FVector2D(Map->Terr.At(x + 12, z) - Map->Terr.At(x - 12, z), Map->Terr.At(x, z + 12) - Map->Terr.At(x, z - 12)) / 24 : FVector2D(0);
	for (UMaterialInstanceDynamic* m : { s->Fm, s->Sm }) { Sk::Vec(m, TEXT("At"), s->p.X, s->p.Y, s->p.Z, 0); Sk::Vec(m, TEXT("Slope"), Sl.X, Sl.Y, 0, 0); }
	s->Sm->SetScalarParameterValue(TEXT("T0"), Time); s->Sm->SetScalarParameterValue(TEXT("T1"), 1e9);
	const FVector Dk = HexV(Kind == 0 ? TEXT("6b5f57") : TEXT("3a3330")), Lt = HexV(Kind == 0 ? TEXT("e4ded6") : Kind == 1 ? TEXT("a39b94") : TEXT("857e78"));
	Sk::Vec(s->Sm, TEXT("Dark"), Dk.X, Dk.Y, Dk.Z, 1); Sk::Vec(s->Sm, TEXT("Light"), Lt.X, Lt.Y, Lt.Z, 1);
	s->Up = FSkB::Arc(FVector(0, 1, 0), FVector(-Sl.X, 1, -Sl.Y));
	for (UStaticMeshComponent* c : { s->Smoke, s->Flames, s->Glow }) SkKit::Vis(c, true);
	Flash = KindName(Kind); Ft = 3;
	return true;
}
void FSkFire::Spawn(const FVector& P, double Yaw, bool bFirst)
{
	double r = Rnd(); int32 k = 0;
	for (int32 i = 0; i < 3; i++) { r -= FK[i].W; if (r <= 0) { k = i; break; } }
	if (Ignite(k, P, Yaw, bFirst)) return;
	for (int32 i = 0; i < 3; i++) if (i != k && Ignite(i, P, Yaw, bFirst)) return;
	if (bFirst) Spawn(P, Yaw);
}
void FSkFire::Hit(int32 i)
{
	FSlot& s = Slots[i];
	if (s.State != 1) return;
	s.Hp -= 0.03 / FK[s.Kind].Tough; s.Wet = 5;
	if (s.Hp > 0.03) return;
	s.State = 2; s.Hp = 0; s.Stop = Time; s.Sm->SetScalarParameterValue(TEXT("T1"), Time);
	double h[4]; Shape(s, s.Show, h); Water.Steam(FVector(s.p.X, s.Top, s.p.Z), h[0]);
	if (++Out > Best) { Best = Out; FSkPrefs::Put(TEXT("bestFire"), Best); }
	Flash = TEXT("out"); Ft = 3; Next = Rnd(5, 10);
	if (PutOut) PutOut();
}
void FSkFire::Start(const FVector& P, double Yaw) { Stop(); bOn = true; Out = 0; Stage->Show(true); Water.Reset(); Spawn(P, Yaw, true); Next = 16; }
void FSkFire::Stop()
{
	bOn = bScooping = bOverWater = false; Flash.Empty(); if (IsValid(Stage)) Stage->Show(false);
	for (FSlot& s : Slots) Off(s);
	for (int32 i = 0; i < 6; i++) { Marks[i] = FVector4(0, 0, 0, 0); Look->Set(6 + i, FVector(0), 0); }
	Look->SetW(4, 0);
}
void FSkFire::Update(double Dt, const FVector& P, const FVector& Vel, double Yaw, bool bDrop, bool bStunt)
{
	if (!bOn) return;
	Time += Dt; const double Night = Look->Now.Night;
	if (Ft > 0 && (Ft -= Dt) <= 0) Flash.Empty();
	if (Burning() < 2 && (Next -= Dt) <= 0) { Spawn(P, Yaw); Next = Rnd(6, 11); }
	TArray<FSkTarget> T;
	for (int32 i = 0; i < Slots.Num(); i++)
	{
		FSlot& s = Slots[i];
		if (!s.State) continue;
		if (s.State == 1) { s.Wet -= Dt; if (s.Wet <= 0) s.Hp = FMath::Min(1.0, s.Hp + Dt * FK[s.Kind].Grow * (1 - 0.6 * Look->Wx.Rain)); }
		else if (Time - s.Stop > 26) { Off(s); continue; }
		else if (s.Bus >= 0 && Time - s.Stop > 6) { Life->ReleaseBus(s.Bus); s.Bus = -1; }
		s.Show += (s.Hp - s.Show) * (1 - FMath::Exp(-Dt * 2.5));
		double h[4]; Shape(s, s.Show, h); const double Al = s.State == 1 ? 1 : FMath::Max(0.0, 1 - (Time - s.Stop) / 0.8);
		s.Fm->SetScalarParameterValue(TEXT("T"), Time); s.Fm->SetScalarParameterValue(TEXT("R"), h[0]); s.Fm->SetScalarParameterValue(TEXT("H"), h[1] * Al);
		s.Sm->SetScalarParameterValue(TEXT("T"), Time); s.Sm->SetScalarParameterValue(TEXT("R"), h[0]); s.Sm->SetScalarParameterValue(TEXT("H"), h[2]); s.Sm->SetScalarParameterValue(TEXT("Scale"), h[3]);
		SkKit::Vis(s.Flames, Al > 0); SkKit::Vis(s.Glow, Al > 0);
		const double g = h[0] * 5 + 14; SkKit::Put(s.Glow, s.Up * FSkB::Scale(g, g, g), s.p + FVector(0, s.Kind == 0 ? 1.5 : 0.9, 0));
		s.Gm->SetScalarParameterValue(TEXT("Strength"), (0.22 + 0.6 * Night) * Al * (0.9 + 0.1 * FMath::Sin(Time * 11 + i)));
		if (s.State != 1) continue;
		T.Add({ i, FVector(s.p.X, s.Top, s.p.Z), h[0] + FK[s.Kind].Pad });
		if (s.Mark >= 0) { FVector4& m = Marks[s.Mark]; m.Z = FMath::Max(m.Z, s.Kind == 2 ? 7.0 : h[0] * 1.1); m.W = FMath::Min(1.0, m.W + Dt / 10); }
	}
	for (int32 i = 0; i < 6; i++) Look->Set(6 + i, FVector(Marks[i].X, Marks[i].Y, Marks[i].Z), Marks[i].W);
	Look->SetW(4, 1);
	bOverWater = IsWater(P.X, P.Z); bScooping = bOverWater && Water.Tank < 1 && P.Y - Map->Terr.At(P.X, P.Z) < 17;
	if (bScooping) Water.Scoop(Dt, P, Vel);
	Water.Update(Dt, P, Vel, bDrop, T, [this](int32 i) { Hit(i); }, bStunt ? 0.1 : 0);
}
