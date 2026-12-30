#include "SkLife.h"
#include "SkLook.h"
#include "SkMap.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/Texture2D.h"
#include "Materials/MaterialInstanceDynamic.h"

static double PMod(double a, double m) { a = FMath::Fmod(a, m); return a < 0 ? a + m : a; }

FSkLife::FSkLife(ASkMap* M, FSkLook* L) : Map(M), Look(L)
{
	Stage = M->GetWorld()->SpawnActor<ASkStage>();
	const FJ& X = M->Bake->Index;
	// traffic: an instance's numbers are its way (first point, points, length, start), speed, sideways, no umbrella, hidden, colour
	Path = M->Bake->Array<FVector4f>(Sk::Obj(X, TEXT("path")), TEXT("d"));
	const int32 Ph = FMath::Max(1, FMath::DivideAndRoundUp(Path.Num(), 2048));
	Path.SetNumZeroed(Ph * 2048);
	UTexture2D* Tex = Sk::MakeFloatTexture(2048, Ph, Path);
	const FJ T = Sk::Obj(X, TEXT("traffic"));
	const TCHAR* Names[KINDS][2] = { { TEXT("cars"), TEXT("car") }, { TEXT("single"), TEXT("bus") }, { TEXT("double"), TEXT("bus2") }, { TEXT("torso"), TEXT("torso") }, { TEXT("head"), TEXT("head") }, { TEXT("umbrella"), TEXT("umbrella") } };
	for (int32 k = 0; k < KINDS; k++)
	{
		FKind& o = K[k];
		const TArray<float> b = M->Bake->Array<float>(Sk::Obj(T, Names[k][0]), TEXT("b"));
		o.n = b.Num() / 16;
		if (!o.n) continue;
		o.B.Reserve(o.n * 11);
		for (int32 i = 0; i < o.n; i++) { const float* m = &b[i * 16]; o.B.Append({ m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[12], m[13], m[14] }); }
		o.M = Sk::Dyn(TEXT("M_Traffic")); o.M->SetTextureParameterValue(TEXT("Path"), Tex);
		o.M->SetScalarParameterValue(TEXT("Bob"), k >= TORSO ? 0.12 : 0); o.M->SetScalarParameterValue(TEXT("Umbrella"), k == UMBRELLA);
		o.C = Stage->Multi(Sk::Geo(Names[k][1], nullptr, true), o.M, o.n, 11);
		o.C->SetCustomData(0, o.n - 1, TConstArrayView<float>(o.B), true);
		if (k >= TORSO) continue;
		o.BeamM = Sk::Dyn(TEXT("M_Beams")); o.BeamM->SetTextureParameterValue(TEXT("Path"), Tex);
		o.Beam = Stage->Multi(SkKit::Billboard(), o.BeamM, o.n, 11);
		o.Beam->SetCustomData(0, o.n - 1, TConstArrayView<float>(o.B), true);
		SkKit::Vis(o.Beam, false);
	}
	// clouds
	CloudM = Sk::Dyn(TEXT("M_Glass"));
	const TSharedPtr<FSkBake> Sh = Sk::Shared();
	if (Sh) for (const TSharedPtr<FJsonValue>& V : Sh->Index->GetArrayField(TEXT("clouds")))
	{
		const FJ c = V->AsObject(); const FVector p = Sk::V3(c, TEXT("p"));
		FCloud o; o.C = Stage->Mesh(Sk::Geo(Sk::Str(c, TEXT("geo"))), CloudM, false); o.C->SetTranslucentSortPriority(-5);
		o.p = FVector(p.X * M->hw, p.Y + 1080, p.Z * M->hh); o.s = Sk::V3(c, TEXT("s")); o.ry = Sk::Num(c, TEXT("ry")); o.Speed = 0.7 + FMath::Fmod(Sk::Num(c, TEXT("i")) * 0.377, 0.6);
		Clouds.Add(o);
	}
	// lamps
	const TArray<FVector3f> Lp = M->Bake->Array<FVector3f>(Sk::Obj(X, TEXT("lamps")), TEXT("d"));
	if (Lp.Num())
	{
		auto At = [&](double dy, const FVector& s) { TArray<FTransform> r; r.Reserve(Lp.Num()); for (const FVector3f& p : Lp) r.Add(FTransform(FQuat::Identity, U(p.X, p.Y + dy, p.Z), s)); return r; };
		const TArray<FTransform> A = At(1.25, FVector(17, 17, 1)), B = At(6.2, FVector(1)), C = At(0, FVector(1));
		PoolM = Sk::Dyn(TEXT("M_Glow")); const FVector g = HexV(TEXT("ffb35c")); Sk::Vec(PoolM, TEXT("Colour"), g.X, g.Y, g.Z, 1);
		HeadM = Sk::Dyn(TEXT("M_Unlit"));
		UMaterialInstanceDynamic* Post = Sk::Dyn(TEXT("M_PlainInst")); const FVector d = HexV(TEXT("4a4f5a")); Sk::Vec(Post, TEXT("Tint"), d.X, d.Y, d.Z, 0);
		TArray<float> One; One.Init(1, Lp.Num() * 4);
		UInstancedStaticMeshComponent* P = Stage->Multi(Sk::Geo(TEXT("lamp_post")), Post, Lp.Num(), 4, false, &C);
		P->SetCustomData(0, Lp.Num() - 1, TConstArrayView<float>(One), true);
		Lamps = { Stage->Multi(SkKit::FlatSquare(), PoolM, Lp.Num(), 0, false, &A), Stage->Multi(Sk::Geo(TEXT("lamp_head")), HeadM, Lp.Num(), 0, false, &B), P };
		for (UPrimitiveComponent* c : Lamps) SkKit::Vis(c, false);
	}
	// birds
	{
		FRandomStream r(4711); int32 n = 0;
		for (int32 f = 0; f < 14; f++)
		{
			FFlock o; const int32 m = 5 + r.RandHelper(6);
			for (int32 b = 0; b < m; b++) o.B.Add({ FVector(r.FRand() - 0.5, (r.FRand() - 0.5) * 0.27, r.FRand() - 0.5) * 30, r.FRand() * 2 * PI });
			o.cx = r.FRandRange(-1, 1) * (M->hw - 1200); o.cz = r.FRandRange(-1, 1) * (M->hh - 900); o.R = 140 + r.FRand() * 260; o.h = 90 + r.FRand() * 120;
			o.w = (0.06 + r.FRand() * 0.06) * (r.FRand() < 0.5 ? 1 : -1); o.a = r.FRand() * 2 * PI; n += m; Flocks.Add(o);
		}
		UMaterialInstanceDynamic* BM = Sk::Dyn(TEXT("M_Unlit")); const FVector c = HexV(TEXT("3b2f2a")); Sk::Vec(BM, TEXT("Colour"), c.X, c.Y, c.Z, 1);
		Birds = Stage->Multi(Sk::Geo(TEXT("bird")), BM, n, 0);
	}
	// paragliders over Vodno
	bool bGl = false; const FJ Spec = Sk::Obj(Sk::Obj(Sk::App(), TEXT("cities")), *M->Id); if (Spec) Spec->TryGetBoolField(TEXT("gliders"), bGl);
	const TArray<TSharedPtr<FJsonValue>>* Cr;
	if (bGl && X->TryGetArrayField(TEXT("cross"), Cr) && Cr->Num() > 1)
	{
		FRandomStream r(1963); const TCHAR* Cols[8] = { TEXT("d8322a"), TEXT("f2c84b"), TEXT("2f6fb5"), TEXT("e98a3a"), TEXT("3e9b5f"), TEXT("8a4fa3"), TEXT("f6f3ee"), TEXT("e0457b") };
		UMaterialInstanceDynamic* A = Sk::Dyn(TEXT("M_PlainInstTwo")), *B = Sk::Dyn(TEXT("M_PlainInst")); Sk::Vec(A, TEXT("Tint"), 1, 1, 1, 0); const FVector d = HexV(TEXT("2f2622")); Sk::Vec(B, TEXT("Tint"), d.X, d.Y, d.Z, 0);
		Canopy = Stage->Multi(Sk::Geo(TEXT("canopy")), A, 8, 4, true); Rig = Stage->Multi(Sk::Geo(TEXT("rig")), B, 8, 4, true);
		for (int32 i = 0; i < 8; i++)
		{
			const FVector c = HexV(Cols[i]); const float q[4] = { (float)c.X, (float)c.Y, (float)c.Z, 0 }, w[4] = { 1, 1, 1, 0 };
			Canopy->SetCustomData(i, TConstArrayView<float>(q, 4), true); Rig->SetCustomData(i, TConstArrayView<float>(w, 4), true);
			const double R = 70 + r.FRand() * 90;
			FGlider g; g.cx = (*Cr)[0]->AsNumber() - 1300 + r.FRand() * 2700; g.cz = (*Cr)[1]->AsNumber() - 260 - r.FRand() * 1150; g.r = R; g.w = 10 / R * (r.FRand() < 0.5 ? 1 : -1); g.a = r.FRand() * 2 * PI; g.h = 110 + r.FRand() * 210; g.ph = r.FRand() * 2 * PI;
			Gliders.Add(g);
		}
	}
	const TArray<TSharedPtr<FJsonValue>>* G;
	if (X->TryGetArrayField(TEXT("gondola"), G) && G->Num() > 1)
	{
		for (const TSharedPtr<FJsonValue>& p : *G) Curve.Add(Sk::V3(p->AsArray()));
		for (int32 i = 0; i + 1 < Curve.Num(); i++) CableLen += FVector::Dist(Curve[i], Curve[i + 1]);
		for (int32 i = 0; i < 10; i++) Cabins.Add(Stage->Mesh(Sk::Geo(TEXT("cabin")), SkKit::Plain(TEXT("d8322a"))));
	}
	PM = Sk::Dyn(TEXT("M_Precip")); Sk::Vec(PM, TEXT("HalfSize"), M->hw, M->hh, 0, 0);
	Precip = Stage->Mesh(SkKit::Quads(24000, 2611), PM, false); Precip->SetTranslucentSortPriority(9); Precip->SetVisibility(false);
}
FSkLife::~FSkLife() { if (IsValid(Stage)) Stage->Destroy(); }

bool FSkLife::Where(int32 k, int32 i, FVector& p, FVector2D& t) const
{
	const float* b = &K[k].B[i * 11];
	const double ln = b[2], d = PMod(b[3] + b[4] * Wt, 2 * ln); const bool bBack = d > ln;
	const double f = (bBack ? 2 * ln - d : d) / ln * (b[1] - 1); const int32 n = FMath::Clamp((int32)f, 0, FMath::Max(0, (int32)b[1] - 2)), q = (int32)b[0] + n;
	if (!Path.IsValidIndex(q + 1)) return false;
	const FVector a(Path[q].X, Path[q].Y, Path[q].Z), c(Path[q + 1].X, Path[q + 1].Y, Path[q + 1].Z);
	t = FVector2D(c.X - a.X, c.Z - a.Z).GetSafeNormal() * (bBack ? -1 : 1);
	p = FMath::Lerp(a, c, f - n) + FVector(-t.Y, 0, t.X) * b[5];
	return true;
}
void FSkLife::Push(int32 k, int32 i)
{
	const TConstArrayView<float> v(&K[k].B[i * 11], 11);
	K[k].C->SetCustomData(i, v, true);
	if (K[k].Beam) K[k].Beam->SetCustomData(i, v, true);
}
void FSkLife::Speed(int32 k, int32 i, double v, bool bFlip) // without a jump
{
	float* b = &K[k].B[i * 11];
	double d = PMod(b[3] + b[4] * Wt, 2.0 * b[2]);
	if (bFlip) d = 2.0 * b[2] - d;
	b[4] = v; b[3] = PMod(d - v * Wt, 2.0 * b[2]);
	Push(k, i);
}
FSkBusAt FSkLife::NearestBus(double x, double z, double r) const
{
	FSkBusAt o; o.D = r; FVector p; FVector2D t;
	for (int32 k = SINGLE; k <= DOUBLE; k++) for (int32 i = 0, n = Count(k); i < n; i++)
	{
		if (!Where(k, i, p, t)) continue;
		const double d = FVector2D(p.X - x, p.Z - z).Size();
		if (d < o.D) { o.bIs = true; o.x = p.X; o.z = p.Z; o.Yaw = FMath::Atan2(t.X, -t.Y); o.D = d; }
	}
	return o;
}
int32 FSkLife::HoldBus(TFunctionRef<bool(double, double)> Ok, FSkBusAt& Out, bool& bDouble)
{
	if (!K[DOUBLE].n) return -1;
	FVector p; FVector2D t;
	for (int32 q = 0; q < 80; q++)
	{
		const int32 k = Rnd() < 0.5 && K[SINGLE].n ? SINGLE : DOUBLE, i = FMath::RandHelper(Count(k)), Key = k * 100000 + i;
		if (Held.Contains(Key) || !Where(k, i, p, t) || !Ok(p.X, p.Z)) continue;
		Speed(k, i, 0); Held.Add(Key);
		Out.bIs = true; Out.x = p.X; Out.z = p.Z; bDouble = k == DOUBLE;
		return Key;
	}
	return -1;
}
void FSkLife::ReleaseBus(int32 Key) { if (Held.Remove(Key)) Speed(Key / 100000, Key % 100000, 5); }
int32 FSkLife::People() const { return FMath::CeilToInt(Count(TORSO) * FMath::Clamp(1 - 0.6 * Look->Wx.Rain - 0.4 * Look->Wx.Snowfall, 0.3, 1.0)); }
void FSkLife::Hide(int32 i, bool b) { for (int32 k = TORSO; k <= UMBRELLA; k++) if (i < K[k].n) { K[k].B[i * 11 + 7] = b; Push(k, i); } }
int32 FSkLife::StartOro(double x, double z)
{
	StopOro();
	TArray<TPair<double, int32>> Near; FVector p; FVector2D t;
	for (int32 i = 0, n = People(); i < n; i++) if (Where(TORSO, i, p, t)) { const double d = FVector2D(p.X - x, p.Z - z).Size(); if (d < 120) Near.Emplace(d, i); }
	Near.Sort([](const auto& a, const auto& b) { return a.Key < b.Key; });
	if (Near.Num() > 12) Near.SetNum(12);
	Ox = x; Oz = z;
	for (const auto& e : Near)
	{
		Oro.Add(e.Value); Hide(e.Value, true);
		USceneComponent* g = Stage->Node();
		for (int32 k = TORSO; k <= HEAD; k++)
		{
			const float* b = &K[k].B[e.Value * 11 + 8]; UMaterialInstanceDynamic* M = Sk::Dyn(TEXT("M_Plain")); Sk::Vec(M, TEXT("Tint"), b[0], b[1], b[2], 0);
			Stage->Mesh(Sk::Geo(k == TORSO ? TEXT("torso") : TEXT("head")), M, true, g);
		}
		Dance.Add(g);
	}
	return Oro.Num();
}
void FSkLife::StopOro()
{
	for (const int32 i : Oro) Hide(i, false);
	for (USceneComponent* g : Dance) { TArray<USceneComponent*> c; g->GetChildrenComponents(false, c); for (USceneComponent* q : c) q->DestroyComponent(); g->DestroyComponent(); }
	Oro.Empty(); Dance.Empty();
}
void FSkLife::Scatter(double x, double z, double r)
{
	FVector p; FVector2D t;
	for (int32 i = 0, n = People(); i < n; i++)
	{
		if (!Where(TORSO, i, p, t) || FVector2D(p.X - x, p.Z - z).Size() > r) continue;
		const double v = FMath::Max(1.2, (double)K[TORSO].B[i * 11 + 4]); const bool bAway = t.X * (p.X - x) + t.Y * (p.Z - z) >= 0;
		for (int32 k = TORSO; k <= UMBRELLA; k++) Speed(k, i, v * 3, !bAway);
		Fled.Add({ i, v, Wt + 3 });
	}
}
void FSkLife::Startle(double x, double z) { for (FFlock& f : Flocks) if (FVector2D(f.x - x, f.z - z).Size() < 500) f.Scare = 1; }
FVector FSkLife::Cable(double t) const
{
	const double f = FMath::Clamp(t, 0.0, 1.0) * (Curve.Num() - 1); const int32 i = FMath::Min((int32)f, Curve.Num() - 2);
	return FMath::Lerp(Curve[i], Curve[i + 1], f - i);
}
void FSkLife::Limit(FKind& k, int32 n)
{
	// Unreal has no "draw only the first n": the rest are hidden once, by their own flag
	if (k.Shown == n) return;
	const int32 a = k.Shown < 0 ? k.n : k.Shown;
	for (int32 i = FMath::Min(a, n); i < FMath::Max(a, n); i++) k.B[i * 11 + 7] = i >= n;
	if (a != n) for (UInstancedStaticMeshComponent* c : { k.C, k.Beam }) if (c) c->SetCustomData(0, k.n - 1, TConstArrayView<float>(k.B), true);
	k.Shown = n;
}

void FSkLife::Update(double Dt, double Dist, const FVector& Eye, const FVector& At, bool bFar)
{
	const FSkTime& s = Look->Now; const FSkWx& w = Look->Wx;
	Pt += Dt; if (bLive) Wt += Dt;
	// light and weather
	const bool bRain = w.Rain + w.Snowfall > 0.001, bNight = s.Night > 0.05;
	SkKit::Vis(Precip, bRain);
	if (bRain)
	{
		const FVector c = FMath::Lerp(Eye, At, 0.35);
		PM->SetScalarParameterValue(TEXT("T"), Pt); Sk::Vec(PM, TEXT("Centre"), c.X, c.Y, c.Z, FMath::Clamp(Dist * 0.4, 50.0, 3000.0)); Sk::Vec(PM, TEXT("Amount"), w.Rain, w.Snowfall, 0, 0);
	}
	FVector c = FMath::Lerp(FVector(1), HexV(TEXT("59608f")), s.Night); c = FMath::Lerp(c, w.Overcast * 0.8, w.Clouds * w.Grey);
	const FVector Gl = s.Sky * 0.35 * 0.25;
	Sk::Vec(CloudM, TEXT("Tint"), c.X, c.Y, c.Z, 0.68 + 0.2 * w.Clouds); Sk::Vec(CloudM, TEXT("Glow"), Gl.X, Gl.Y, Gl.Z, 0);
	for (UPrimitiveComponent* l : Lamps) SkKit::Vis(l, bNight);
	if (PoolM && bNight) { PoolM->SetScalarParameterValue(TEXT("Strength"), 0.6 * SStep(0.1, 0.9, s.Night)); const FVector h = HexV(TEXT("fff1c4")) * (0.4 + 0.6 * s.Night); Sk::Vec(HeadM, TEXT("Colour"), h.X, h.Y, h.Z, 1); }
	// traffic
	const double Cs = FMath::Clamp(Dist / 1100, 1.0, 3.2), Ps = FMath::Clamp(Dist / 520, 1.25, 6.0);
	for (int32 k = 0; k < KINDS; k++)
	{
		FKind& o = K[k]; if (!o.C) continue;
		const bool bFoot = k >= TORSO;
		o.M->SetScalarParameterValue(TEXT("T"), Wt); o.M->SetScalarParameterValue(TEXT("Size"), bFoot ? Ps : Cs);
		SkKit::Vis(o.C, !bFoot || (Dist < 9000 && (k != UMBRELLA || w.Rain > 0.02)));
		if (Oro.Num() == 0) Limit(o, bFoot ? FMath::Min(People(), o.n) : Count(k));
		if (o.Beam) { SkKit::Vis(o.Beam, s.Night > 0.1); if (s.Night > 0.1) { o.BeamM->SetScalarParameterValue(TEXT("T"), Wt); o.BeamM->SetScalarParameterValue(TEXT("Size"), Cs); } }
	}
	while (Fled.Num() && Fled[0].Until < Wt) { for (int32 k = TORSO; k <= UMBRELLA; k++) Speed(k, Fled[0].i, Fled[0].v); Fled.RemoveAt(0); }
	const double R = 3.2 + Oro.Num() * 0.18;
	for (int32 k = 0; k < Dance.Num(); k++)
	{
		const double a = double(k) / Dance.Num() * 2 * PI + Wt * 0.55, x = Ox + FMath::Cos(a) * R, z = Oz + FMath::Sin(a) * R, tx = -FMath::Sin(a), tz = FMath::Cos(a);
		FSkB b; b.X = FVector(tx, 0, tz) * Ps; b.Y = FVector(0, Ps, 0); b.Z = FVector(-tz, 0, tx) * Ps;
		SkKit::Put(Dance[k], b, FVector(x, Map->Terr.At(x, z) + 1 + FMath::Abs(FMath::Sin(Wt * 7 + k)) * 0.3, z));
	}
	// clouds drift from the west; their shadows are drawn by the ink pass
	const double g = 1 + 0.7 * w.Clouds;
	for (int32 i = 0; i < Clouds.Num(); i++)
	{
		FCloud& o = Clouds[i];
		o.p.X += 9 * o.Speed * Dt; o.p.Z += 2.5 * o.Speed * Dt;
		if (o.p.X > Map->hw + 400) o.p.X = -Map->hw - 400;
		if (o.p.Z > Map->hh + 400) o.p.Z = -Map->hh - 400;
		SkKit::Put(o.C, FSkB::Yaw(o.ry) * FSkB::Scale(o.s.X * g, o.s.Y * g, o.s.Z * g), o.p);
		if (i < 36) Look->Set(20 + i, FVector(o.p.X, o.p.Z, o.s.X * 1.05 * g), o.p.Y);
	}
	const double Sc = bFar ? FMath::Clamp(Dist / 700, 1.0, 5.0) : 1;
	TArray<FTransform> Xf;
	for (FFlock& f : Flocks)
	{
		f.Scare = FMath::Max(0.0, f.Scare - Dt * 0.2); f.a += f.w * Dt * (1 + 3 * f.Scare);
		f.x = f.cx + FMath::Cos(f.a) * f.R; f.z = f.cz + FMath::Sin(f.a) * f.R;
		const double y = Map->Terr.At(f.x, f.z) + f.h + f.Scare * 80, q = FMath::Sign(f.w); const FSkB b = FSkB::Yaw(FMath::Atan2(FMath::Sin(f.a) * q, -FMath::Cos(f.a) * q));
		for (const FBird& d : f.B) { const double Flap = (0.35 + 0.65 * FMath::Abs(FMath::Sin(Pt * 7 + d.ph))) * 2 - 1; Xf.Add((b * FSkB::Scale(1.6 * Sc, 1.6 * Flap * Sc, 1.6 * Sc)).At(FVector(f.x + d.p.X, y + d.p.Y + FMath::Sin(Pt * 0.8 + d.ph) * 2, f.z + d.p.Z))); }
	}
	Birds->BatchUpdateInstancesTransforms(0, Xf, false, true, true);
	if (Canopy)
	{
		const bool b = s.Night < 0.5 && w.Rain + w.Snowfall < 0.25; SkKit::Vis(Canopy, b); SkKit::Vis(Rig, b);
		if (b)
		{
			Xf.Reset();
			for (FGlider& o : Gliders)
			{
				o.a += o.w * Dt;
				const double cx = o.cx + FMath::Sin(Pt * 0.021 + o.ph) * 140, cz = o.cz + FMath::Cos(Pt * 0.017 + o.ph) * 90, x = cx + FMath::Cos(o.a) * o.r, z = cz + FMath::Sin(o.a) * o.r, q = FMath::Sign(o.w);
				const double y = FMath::Max(Map->Terr.At(cx, cz) + o.h + FMath::Sin(Pt * 0.05 + o.ph) * 55, Map->Terr.At(x, z) + 45);
				Xf.Add((FSkB::Yaw(FMath::Atan2(FMath::Sin(o.a) * q, -FMath::Cos(o.a) * q)) * FSkB::Roll(-q * 0.3) * FSkB::Scale(1.5 * Sc, 1.5 * Sc, 1.5 * Sc)).At(FVector(x, y, z)));
			}
			Canopy->BatchUpdateInstancesTransforms(0, Xf, false, true, true); Rig->BatchUpdateInstancesTransforms(0, Xf, false, true, true);
		}
	}
	if (bLive) Gt += Dt;
	for (int32 k = 0; k < Cabins.Num(); k++) // up the mountain on one side, down on the other, at 5 m/s
	{
		const double t = PMod(k / 10.0 + Gt * 5 / CableLen, 1), u = t < 0.5 ? t * 2 : 2 - t * 2; const FVector d = Cable(FMath::Min(1.0, u + 0.004)) - Cable(FMath::Max(0.0, u - 0.004));
		SkKit::Put(Cabins[k], FSkB::Yaw(FMath::Atan2(d.X, d.Z)), Cable(u) + FVector(-d.Z, 0, d.X).GetSafeNormal() * (t < 0.5 ? 2.2 : -2.2));
	}
}
