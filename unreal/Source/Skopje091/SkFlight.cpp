#include "SkFlight.h"
#include "SkApp.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/Texture2D.h"
#include "Materials/MaterialInstanceDynamic.h"

static double Ease(double Dt, double k) { return 1 - FMath::Exp(-Dt * k); }

// ---------------------------------------------------------------- banner
void FSkBanner::Init(ASkStage* S, const FString& City)
{
	static FJ C;
	if (!C) { const TSharedPtr<FSkBake> B = FSkBake::OpenAt(Sk::DataDir() / TEXT("country")); if (B) C = Sk::Obj(B->Index, TEXT("banners")); }
	const TArray<TSharedPtr<FJsonValue>>* L = nullptr;
	if (C) C->TryGetArrayField(FStringView(City), L);
	for (int32 i = 0; i < 2; i++)
	{
		UMaterialInstanceDynamic* M = Sk::Dyn(TEXT("M_Banner"));
		if (L) if (UTexture2D* T = Sk::Picture((*L)[i]->AsString())) M->SetTextureParameterValue(TEXT("Tex"), T);
		Cloth[i] = S->Multi(SkKit::Billboard(), M, N, 8);
	}
	Rope = S->Mesh(SkKit::Tube(0.07, 0.07, 1, 5, false), SkKit::Plain(TEXT("4b3428")));
	Pole = S->Mesh(SkKit::Tube(0.16, 0.16, 6.57, 6, true), SkKit::Plain(TEXT("7a1f1a")));
	Set(false);
}
void FSkBanner::Set(bool b)
{
	bOn = b;
	for (int32 i = 0; i < 2; i++) SkKit::Vis(Cloth[i], b && i == Text);
	SkKit::Vis(Rope, b); SkKit::Vis(Pole, b);
}
void FSkBanner::Show(double Seconds, const FVector& Tail, const FVector& Fwd, int32 Which)
{
	if (Which != Text) { Text = Which; bOn = false; }
	if (!bOn) { Out = 0; for (int32 i = 0; i <= N; i++) P[i] = Tail - Fwd * (11 + i * 0.2); Set(true); }
	Left = Seconds;
}
void FSkBanner::Update(double Dt, const FVector& Tail, const FVector& Fwd)
{
	if (!bOn) return;
	Clock += Dt; Left -= Dt;
	Out = FMath::Clamp(Out + (Left > 0 ? Dt / 1.3 : -Dt), 0.0, 1.0);
	if (Left <= 0 && Out <= 0) { Set(false); return; }
	const double Seg = FMath::Max(46.0 / N * Out, 0.05);
	FVector Prev = Tail;
	for (int32 i = 0; i <= N; i++)
	{
		FVector d = P[i] - Prev;
		if (d.SizeSquared() < 1e-6) d = -Fwd;
		FVector p = Prev + d.GetSafeNormal() * (i ? Seg : 11);
		p.Y += (Prev.Y - 0.4 - p.Y) * FMath::Min(1.0, Dt * 0.8) * (i ? 0.3 : 1);
		P[i] = Prev = p;
	}
	FVector Q[N + 1];
	for (int32 i = 0; i <= N; i++)
	{
		FVector d = P[FMath::Min(i + 1, N)] - P[FMath::Max(i - 1, 0)]; d.Y = 0; d = d.GetSafeNormal();
		Q[i] = P[i] + FVector(-d.Z, 0, d.X) * ((FMath::Sin(i * 0.62 - Clock * 9) * 0.75 + FMath::Sin(i * 0.23 - Clock * 4.1) * 0.5) * i / N * Out);
	}
	float B[N * 8];
	for (int32 i = 0; i < N; i++) for (int32 k = 0; k < 2; k++) { float* o = B + i * 8 + k * 4; o[0] = Q[i + k].X; o[1] = Q[i + k].Y; o[2] = Q[i + k].Z; o[3] = float(i + k) / N; }
	Cloth[Text]->SetCustomData(0, N - 1, TConstArrayView<float>(B, N * 8), true);
	const FVector r = P[0] - Tail;
	SkKit::Put(Rope, FSkB::Arc(FVector(0, 1, 0), r) * FSkB::Scale(1, r.Size(), 1), (Tail + P[0]) / 2);
	SkKit::Put(Pole, FSkB(), P[0]);
}

// ---------------------------------------------------------------- the planes
const FSkFlight::FCraft FSkFlight::PROP = { 55, 140, 0.75, 38, 1500, 230, 62, 20 };
const FSkFlight::FCraft FSkFlight::JET = { 368, 736, 0.75, 150, 5200, 420, 58, 14 };

void FSkFlight::Init(ASkApp* A, const FString& City)
{
	App = A;
	ASkStage* S = A->FlightStage;
	Plane = S->Node();
	auto Add = [&](const TCHAR* n) { FSkModel m = S->Model(n); m.Root->AttachToComponent(Plane, FAttachmentTransformRules::KeepRelativeTransform); return m; };
	Cessna = Add(TEXT("plane")); Tractor = Add(TEXT("tractor")); Eagle = Add(TEXT("jet"));
	for (int32 i = 0; i < 4; i++) if (USceneComponent* f = Eagle.Find(FString::Printf(TEXT("flame%d"), i))) Fl.Emplace(f, f->GetRelativeScale3D());
	if (UStaticMeshComponent* c = Cast<UStaticMeshComponent>(Eagle.Find(TEXT("cone")))) Cone = Cast<UMaterialInstanceDynamic>(c->GetMaterial(0));
	Banner.Init(S, City);
	bActive = false; Models();
}
void FSkFlight::Models()
{
	const bool v = bActive;
	SkKit::Vis(Cessna.Root, v && !bJet && !bFire); SkKit::Vis(Tractor.Root, v && bFire); SkKit::Vis(Eagle.Root, v && bJet);
	Flames(false); SkKit::Vis(Eagle.Find(TEXT("cone")), false);
}
void FSkFlight::Flames(bool b) { for (const auto& f : Fl) SkKit::Vis(f.Key, b); }
void FSkFlight::Park(bool b, const FVector& At)
{
	SkKit::Vis(Cessna.Root, b);
	if (b) SkKit::Put(Plane, FSkB(), At);
}
void FSkFlight::Start(const FVector& At, double Y, double Speed0)
{
	bActive = true; Yaw = Y; Pitch = Bank = 0; Speed = Speed0 > 0 ? Speed0 : Craft.Speed;
	FloorNow = FloorWant = Craft.Floor; StuntKind = 0; Low = KAim = KDrop = Side = Swing = 0; bAim = bFalling = false;
	Banner.Stop(); In = FSkInput();
	Pos = FVector(At.X, FMath::Max(At.Y, Ground(At.X, At.Z)) + Craft.Start, At.Z);
	Models();
	Cp = Pos - Fwd() * (Craft.Back + 8) + FVector(0, Craft.Up + 2, 0);
	Update(0);
}
void FSkFlight::Stop() { bActive = false; StuntKind = 0; Banner.Stop(); Models(); }
void FSkFlight::SetJet(bool b)
{
	if (b && bFire) return;
	bJet = b; Craft = b ? JET : PROP; Models(); FloorWant = Craft.Floor;
	if (bActive) FloorNow = FMath::Max(FloorNow, FMath::Min(FloorWant, Agl()));
}
void FSkFlight::SetFire(bool b)
{
	bFire = b;
	if (b) { bJet = false; Craft = PROP; }
	Models();
	if (!b) { bAim = bFalling = false; FloorWant = Craft.Floor; Banner.Stop(); }
}
bool FSkFlight::Stunt(bool bLoop, int32 Dir)
{
	if (!bActive || StuntKind) return false;
	if (bLoop && Dir < 0 && Agl() - FloorNow - 25 < 2 * Speed / 1.7 + 10) { Low = 1.5; return false; }
	StuntKind = bLoop ? 2 : 1; StuntDir = Dir; StuntA = 0;
	return true;
}
void FSkFlight::Celebrate() { Banner.Show(9, Pos - Fwd() * 7.5, Fwd()); Swing = 4.5; }

void FSkFlight::Update(double Dt)
{
	if (!bActive) return;
	Dt = FMath::Min(Dt, 0.05);
	double Turn = FMath::Clamp(In.Turn, -1.0, 1.0), Climb = FMath::Clamp(In.Climb, -1.0, 1.0) * (bInvert ? -1 : 1);
	bBoosting = In.bBoost && !In.bSlow; bDropping = bFire && In.bDrop; bShooting = bJet && In.bShoot;
	Warn.Empty();
	// keep inside the map, unless a neighbouring map lies ahead of the F-15
	const double m = bJet ? FMath::Min(1.5 * Speed / Craft.Turn, 0.35 * FMath::Min(hw, hh)) : 450;
	const bool bEdge = FMath::Abs(Pos.X) > hw - m || FMath::Abs(Pos.Z) > hh - m, bOpen = bJet && EdgeOpen && bEdge && EdgeOpen(Pos.X, Pos.Z);
	if (!bOpen && bEdge) { Turn = FMath::Clamp(Wrap(FMath::Atan2(-Pos.X, Pos.Z) - Yaw) * 2, -1.0, 1.0); Warn = TEXT("edge"); }
	FloorNow += FMath::Clamp(FloorWant - FloorNow, -40 * Dt, 14 * Dt);
	const double Soft = bJet ? 120 : 8 + 17 * FMath::Clamp((FloorNow - 8) / 30, 0.0, 1.0), Under = Ground(Pos.X, Pos.Z);
	double g = Under;
	if (bJet) for (const double s : { 0.5, 1.0, 1.8 }) g = FMath::Max(g, Ground(Pos.X + FMath::Sin(Yaw) * Speed * s, Pos.Z - FMath::Cos(Yaw) * Speed * s) - 25 * s);
	const double a = Pos.Y - g;
	if (a < FloorNow + Soft) { Climb = FMath::Max(Climb, (FloorNow + Soft - a) / Soft); if (Pos.Y - Under < FloorNow + 5) Warn = TEXT("low"); }
	if (Pos.Y > Craft.Max) Climb = FMath::Min(Climb, -0.5);
	if (Low > 0) { Low -= Dt; if (Warn.IsEmpty()) Warn = TEXT("low"); }
	// stunts
	const bool bLoop = StuntKind == 2; double Roll = 0; bool bStunted = false;
	if (StuntKind)
	{
		const double st = Dt * (bLoop ? 1.7 / (2 * PI) : 1 / 1.1);
		if (bLoop) Pitch += StuntDir * FMath::Min(st, 1 - StuntA) * 2 * PI;
		StuntA += st;
		if (StuntA >= 1) { if (bLoop) Pitch -= StuntDir * 2 * PI; bStunted = bFire; StuntKind = 0; }
		else if (!bLoop) Roll = -StuntDir * 2 * PI * StuntA * StuntA * (3 - 2 * StuntA);
	}
	if (bLoop) Turn = 0;
	const double Ds = ((In.bSlow ? Craft.Boost * 0.25 : bBoosting ? Craft.Boost : Craft.Speed) - Speed) * Ease(Dt, 1.6);
	Speed += Ds;
	Yaw = Wrap(Yaw + Turn * Craft.Turn * Dt * (0.8 + 0.2 * FMath::Min(2.0, Craft.Speed / Speed)));
	Bank += (-Turn * 0.65 - Bank) * Ease(Dt, 3);
	if (!bLoop) Pitch += (Climb * 0.32 - Pitch) * Ease(Dt, 2.2);
	const FVector f = Fwd();
	Pos += f * Speed * Dt;
	if (!bOpen) { Pos.X = FMath::Clamp(Pos.X, -hw + 60, hw - 60); Pos.Z = FMath::Clamp(Pos.Z, -hh + 60, hh - 60); }
	Pos.Y = FMath::Max(Pos.Y, Ground(Pos.X, Pos.Z) + FloorNow * (bJet ? 0.5 : 1));
	Body = FSkB::Euler(FVector(Pitch, -Yaw, Bank + Roll));
	SkKit::Put(Plane, Body, Pos);
	if (bJet) Craftwork(Dt, Ds);
	else if (USceneComponent* p = (bFire ? Tractor : Cessna).Find(TEXT("prop"))) p->AddLocalRotation(FQuat(FVector(0, 1, 0), -Dt * (bBoosting ? 60 : 35)));
	if (bStunted && !(Banner.bOn && Banner.Text == 0)) { Banner.Show(6, Pos - f * 7.5, f, 1); Swing = 3; }
	Banner.Update(Dt, Pos - f * 7.5, f);
	// the chase camera
	Swing = FMath::Max(0.0, Swing - Dt);
	const double e = Dt == 0 ? 1 : Ease(Dt, 1.7);
	Side += ((Swing > 0 && Banner.bOn ? 1 : 0) - Side) * e;
	KAim += ((bFire && (bAim || bFalling) && Side < 0.05 ? 1 : 0) - KAim) * e;
	KDrop += ((bFalling ? 1 : 0) - KDrop) * e;
	const double Ahead = KAim * (1 - KDrop), Below = KAim * KDrop, h = FMath::Clamp(Pos.Y - AimY, 20.0, 190.0), Far = KAim * FMath::Max(1.0, h / 75);
	const double Back = Craft.Back + FMath::Max(0.0, Speed - Craft.Speed) * (bJet ? 0.03 : 0.12) + 46 * Side + 88 * Far;
	const FVector Fl0 = Flat(Yaw - 0.62 * Side);
	FVector Want = Pos - Fl0 * Back + FVector(0, Craft.Up + 90 * Far - (bLoop ? FMath::Sin(Pitch) * 0.32 : Pitch) * 30, 0);
	Want.Y = FMath::Max(Want.Y, Ground(Want.X, Want.Z) + 12);
	Cp = Dt == 0 ? Want : FMath::Lerp(Cp, Want, Ease(Dt, 3.5));
	FVector L = Pos + (bLoop ? Fl0 : f) * ((bJet ? 45 : 30) + 100 * FMath::Max(1.0, h / 75) * Ahead - 12 * Below - 72 * Side);
	L.Y -= 0.42 * h * Ahead + (0.5 * h + 16) * Below;
	FVector Shake(0), Up(0, 1, 0);
	if (bJet && KickT > 0) { Shake = FVector(Rnd(-0.5, 0.5), Rnd(-0.5, 0.5), Rnd(-0.5, 0.5)) * 0.9 * KickT * KickT; Up += Right() * (Rnd(-0.5, 0.5) * 0.012 * KickT); }
	App->Place(Cp + Shake, L + Shake, Up);
	bWas = bBoosting;
}

void FSkFlight::Craftwork(double Dt, double Ds)
{
	if (bBoosting && !bWas) { KickT = 1; bKickNew = true; }
	KickT = FMath::Max(0.0, KickT - Dt * 1.1);
	for (int32 k = 1; k <= 2; k++) if (Speed - Ds < k * 343 && Speed >= k * 343) { SonicT = 0.001; bSonicNew = true; }
	USceneComponent* C = Eagle.Find(TEXT("cone"));
	if (SonicT > 0 && C)
	{
		SonicT += Dt;
		const double f = FMath::Max(0.0, 1 - SonicT / 0.9), g = 1 - f;
		SkKit::Vis(C, f > 0);
		if (Cone) Sk::Vec(Cone, TEXT("Tint"), 1, 1, 1, 0.85 * f);
		C->SetRelativeScale3D(FVector(1 + 0.4 * g, 1 + 0.8 * g, 1 + 0.4 * g));
		if (f <= 0) SonicT = 0;
	}
	const double Burn = Burner(), Kick = KickT * KickT, w = 1 + 0.35 * Kick;
	Clock += Dt;
	for (int32 i = 0; i < Fl.Num(); i++)
	{
		SkKit::Vis(Fl[i].Key, Burn > 0.05 || Kick > 0.02);
		Fl[i].Key->SetRelativeScale3D(FVector(w, FMath::Max(0.01, FMath::Max(Burn, Kick) * (1 + 1.1 * Kick) * (0.85 + 0.15 * FMath::Sin(Clock * 40 + i))), w));
	}
}

// ---------------------------------------------------------------- rockets
void FSkRockets::Init(ASkStage* S)
{
	Stage = S;
	UMaterialInstanceDynamic* Soft = Sk::Dyn(TEXT("M_Puff")); Soft->SetScalarParameterValue(TEXT("Kind"), 1);
	Softs.Init(S, 1400, Soft, 1); Puffs.Init(S, 1600, Sk::Mat(TEXT("M_Puff")), 2); Glows.Init(S, 240, Sk::Mat(TEXT("M_PuffGlow")), 3);
}
static const FVector RW = HexV(TEXT("efe9df")), RG = HexV(TEXT("b9b2aa")), RD = HexV(TEXT("6f6a66")), SOOT = HexV(TEXT("4b4440")), FY = HexV(TEXT("fff1b0")), FO = HexV(TEXT("ffa53a")), FR = HexV(TEXT("d8462a")), GO = HexV(TEXT("ffb45a")), GW = HexV(TEXT("fff4d8"));
void FSkRockets::Explode(const FVector& At)
{
	const FVector O(0);
	Booms.Add(At);
	Glows.Emit(At + FVector(0, 6, 0), O, 0.35, 20, 70, GW, GO);
	Glows.Emit(At + FVector(0, 8, 0), O, 0.6, 26, 34, GO, FR, 0.4);
	for (int32 i = 0; i < 18; i++) { const double a = Rnd(0, 2 * PI), up = Rnd(0.3, 1.2), sp = Rnd(18, 48), h = sp * (1 - up * 0.5); Puffs.Emit(At + FVector(0, 2, 0), FVector(FMath::Cos(a) * h, sp * up, FMath::Sin(a) * h), Rnd(0.6, 1.1), Rnd(4, 7), Rnd(9, 14), Rnd() < 0.4 ? FY : FO, Rnd() < 0.5 ? FR : SOOT, 1, 0, 0.3); }
	for (int32 i = 0; i < 16; i++) { const double a = Rnd(0, 2 * PI), sp = Rnd(12, 35); Puffs.Emit(At + FVector(0, 2, 0), FVector(FMath::Cos(a) * sp, Rnd(40, 90), FMath::Sin(a) * sp), Rnd(1.4, 2.2), 1.4, 0.8, FO, SOOT, 1, 1); }
	for (int32 i = 0; i < 16; i++) { const double a = Rnd(0, 2 * PI), r = Rnd(5, 21); Puffs.Emit(At + FVector(FMath::Cos(a) * r, Rnd(3, 19), FMath::Sin(a) * r), FVector(FMath::Cos(a) * 4, Rnd(7, 16), FMath::Sin(a) * 4), Rnd(4, 7), Rnd(5, 9), Rnd(15, 25), RD, RG, 0.85, 0, 1); }
}
void FSkRockets::Blast(const FVector& At) { Explode(At); Explode(At + FVector(8, 0, -6)); Explode(At + FVector(-7, 2, 7)); }
void FSkRockets::Contrail(int32 K, const FVector& a, const FVector& b)
{
	const double ln = FVector::Dist(a, b);
	Left[K] += ln;
	while (Left[K] > 7) { Softs.Emit(FMath::Lerp(a, b, 1 - (Left[K] - 7) / FMath::Max(ln, 1e-3)), FVector(0), Rnd(2.6, 3.2), 0.7, 3.2, FVector(1), FVector(1), 0.55); Left[K] -= 7; }
}
void FSkRockets::Update(double Dt, bool bFire, const FVector& Pos, const FVector& Fwd, const FVector& Right, double Speed)
{
	bLaunched = false; Booms.Reset(); Cool -= Dt;
	if (bFire && Cool <= 0)
	{
		for (int32 s = -1; s <= 1; s += 2)
		{
			if (List.Num() >= 10) { SkKit::Vis(List[0].n, false); Free.Add(List[0].n); List.RemoveAt(0); }
			USceneComponent* n;
			if (Free.Num()) n = Free.Pop();
			else { n = Stage->Node(); Stage->Mesh(Sk::Geo(TEXT("rocket")), SkKit::Plain(TEXT("f1ece4")), true, n); Stage->Mesh(Sk::Geo(TEXT("rocket_nose")), SkKit::Plain(TEXT("d8322a")), true, n); }
			n->SetVisibility(true, true);
			FRocket r; r.n = n; r.p = Pos + Right * s * 4.2 + FVector(0, -1.2, 0) - Fwd; r.v = Fwd * (Speed + 420 * Rnd(0.97, 1.03));
			List.Add(r);
			Puffs.Emit(r.p, FVector(0), 0.9, 2, 7, RW, RG, 0.8);
		}
		bLaunched = true; Cool = 0.32;
	}
	for (int32 i = List.Num() - 1; i >= 0; i--)
	{
		FRocket& r = List[i];
		r.Age += Dt; r.v.Y -= 4.9 * Dt;
		const FVector d = r.v.GetSafeNormal();
		r.Trail += r.v.Size() * Dt;
		while (r.Trail > 16) { r.Trail -= 16; Puffs.Emit(r.p - d * r.Trail + FVector(Rnd(-0.5, 0.5), 0, Rnd(-0.5, 0.5)), FVector(0), Rnd(1.1, 1.6), 1.6, Rnd(6, 9), RW, RG, 0.75, 0, 0.3); }
		r.p += r.v * Dt;
		SkKit::Put(r.n, FSkB::Arc(FVector(0, 0, -1), d), r.p);
		const double g = Ground(r.p.X, r.p.Z); const bool bHit = r.p.Y <= g;
		if (bHit) Explode(FVector(r.p.X, g, r.p.Z));
		if (bHit || r.Age > 7) { SkKit::Vis(r.n, false); Free.Add(r.n); List.RemoveAt(i); continue; }
		Glows.Emit(r.p - d * 2, FVector(0), 0.05, 3.2, 2.6, GW, GO);
	}
	Puffs.Step(Dt); Glows.Step(Dt); Softs.Step(Dt);
}
void FSkRockets::Clear()
{
	for (FRocket& r : List) { SkKit::Vis(r.n, false); Free.Add(r.n); }
	List.Empty(); Cool = 0; Left[0] = Left[1] = 0; Puffs.Clear(); Glows.Clear(); Softs.Clear();
}

// ---------------------------------------------------------------- ejecting
void FSkEject::Init(ASkApp* A)
{
	App = A; Stage = A->GetWorld()->SpawnActor<ASkStage>();
	M = Stage->Model(TEXT("eject"));
	const TArray<TSharedPtr<FJsonValue>>* L;
	const TSharedPtr<FSkBake> B = Sk::Shared();
	if (B && Sk::Obj(B->Index, TEXT("models"))->TryGetArrayField(TEXT("chute_lines"), L))
	{
		TArray<FVector> P;
		for (int32 i = 0; i + 2 < L->Num(); i += 3) P.Add(FVector((*L)[i]->AsNumber(), (*L)[i + 1]->AsNumber(), (*L)[i + 2]->AsNumber()));
		Stage->Mesh(SkKit::Lines(P, 0.02), SkKit::Plain(TEXT("4b3428"), true), false, M.Find(TEXT("chute")));
	}
	Stage->Show(false);
}
void FSkEject::Start(const FVector& p, const FVector& v, double y)
{
	bActive = true; T = 0; Pos = p + FVector(0, 2, 0); Vel = v * 0.12 + FVector(0, 48, 0); Yaw = y; Sp = Pos; bFell = false;
	Stage->Show(true); SkKit::Vis(M.Find(TEXT("seat")), true); SkKit::Vis(M.Find(TEXT("chute")), false);
	Cp = App->Eye;
}
void FSkEject::Stop() { bActive = false; Stage->Show(false); }
bool FSkEject::Update(double Dt, double Sx, double Sy)
{
	Dt = FMath::Min(Dt, 0.05); T += Dt;
	const double h = Agl(); const bool bOpen = T > 1.1; const FVector f = Flat(Yaw);
	USceneComponent* Seat = M.Find(TEXT("seat")), *Chute = M.Find(TEXT("chute"));
	double e = 1;
	if (!bOpen) { Vel.Y -= 9.8 * Dt; Vel *= FMath::Exp(-Dt * 0.6); Sp = Pos; if (T > 0.45) SkKit::Vis(M.Find(TEXT("burner")), false); }
	else
	{
		Vel.Y += (-FMath::Clamp(h / 6, 7.0, 60.0) - Vel.Y) * Ease(Dt, 1.8);
		Yaw += FMath::Clamp(Sx, -1.0, 1.0) * 0.7 * Dt;
		const double Drift = 4 + 6 * FMath::Clamp(Sy, 0.0, 1.0), k = Ease(Dt, 0.8);
		Vel.X += (f.X * Drift - Vel.X) * k; Vel.Z += (f.Z * Drift - Vel.Z) * k;
		if (!bFell) { bFell = true; Sv = Vel + FVector(1.5, 0, 0.5); }
		if (Seat && Seat->GetVisibleFlag()) { Sv.Y -= 9.8 * Dt; Sp += Sv * Dt; if (Sp.Y < Ground(Sp.X, Sp.Z)) SkKit::Vis(Seat, false); }
		SkKit::Vis(Chute, true);
		e = 1 - FMath::Pow(1 - FMath::Min(1.0, (T - 1.1) / 0.9), 3);
	}
	Pos += Vel * Dt;
	const double g = Ground(Pos.X, Pos.Z); const bool bLanded = bOpen && Pos.Y <= g + 0.05;
	if (bLanded) Pos.Y = g;
	const double Sway = bOpen ? FMath::Sin((T - 1.1) * 1.7) * 0.12 * FMath::Min(1.0, h / 20) : 0;
	SkKit::Put(M.Find(TEXT("pilot")), FSkB::Euler(FVector(Sway, -Yaw, bOpen ? 0 : FMath::Sin(T * 9) * 0.3)), Pos);
	SkKit::Put(Chute, FSkB::Euler(FVector(Sway, -Yaw, 0)) * FSkB::Scale(0.15 + 0.85 * e, 0.3 + 0.7 * e, 0.15 + 0.85 * e), Pos);
	SkKit::Put(Seat, FSkB::Euler(FVector(bOpen ? T * 2 : 0, -Yaw, 0)), Sp);
	FVector Want = Pos - f * 26 + FVector(0, bOpen ? 8 : 4, 0);
	Want.Y = FMath::Max(Want.Y, Ground(Want.X, Want.Z) + 3);
	Cp = FMath::Lerp(Cp, Want, Ease(Dt, bOpen ? 2.5 : 5));
	App->Place(Cp, Pos + f * 6 + FVector(0, bOpen ? 3 : 1, 0));
	return bLanded;
}
