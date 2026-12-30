#include "SkMap.h"
#include "Async/Async.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/Texture2D.h"
#include "Materials/MaterialInstanceDynamic.h"

static constexpr double TREES_HI = 1250, TREES_LO = 3600, GROUND = 4300;

double FSkTerr::At(double x, double z) const
{
	if (!h.Num()) return 0;
	double fx = FMath::Clamp((x - x0) / cell, 0.0, nx - 1.001), fz = FMath::Clamp((z - z0) / cell, 0.0, nz - 1.001);
	const int32 i = (int32)fx, j = (int32)fz;
	fx -= i; fz -= j;
	const double b = V(i + 1, j), c = V(i, j + 1);
	if (fx + fz <= 1) { const double a = V(i, j); return a + (b - a) * fx + (c - a) * fz; }
	const double d = V(i + 1, j + 1);
	return d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
}

ASkMap::ASkMap()
{
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	RootComponent->SetMobility(EComponentMobility::Movable);
}

void ASkMap::Start(const FString& InId, bool bInLite)
{
	Id = InId; bLite = bInLite;
	Done = MakeShared<TQueue<TSharedPtr<FSkLoaded>, EQueueMode::Mpsc>>();
	Cancel = MakeShared<TAtomic<bool>>(false);
	if (bLite) { First = Async(EAsyncExecution::ThreadPool, [InId] { return FSkFirst::Read(InId, true); }); return; }
	if (const TSharedPtr<FSkFirst> F = FSkFirst::Read(Id)) Setup(*F);
}

TSharedPtr<FSkFirst> FSkFirst::Read(const FString& Id, bool bAll)
{
	TSharedPtr<FSkFirst> F = MakeShared<FSkFirst>();
	F->Bake = FSkBake::Open(Id); if (!F->Bake) return nullptr;
	const FJ& X = F->Bake->Index; const FJ Lm = Sk::Obj(X, TEXT("landmarks"));
	F->h = F->Bake->Array<uint16>(Sk::Obj(X, TEXT("terrain")), TEXT("d"));
	F->Skirt = F->Bake->Mesh(X, TEXT("skirt")); F->Solid = F->Bake->Mesh(Lm, TEXT("solid")); F->Glass = F->Bake->Mesh(Lm, TEXT("glass"));
	const TArray<TSharedPtr<FJsonValue>>* Tx;
	if (Lm && Lm->TryGetArrayField(TEXT("tex"), Tx)) for (const TSharedPtr<FJsonValue>& V : *Tx) F->Tex.Add(F->Bake->Mesh(V->AsObject(), TEXT("m")));
	if (bAll) for (const TCHAR* k : { TEXT("traffic"), TEXT("path"), TEXT("lamps"), TEXT("walk") }) F->Bake->Warm(X->TryGetField(k));
	return F;
}

void ASkMap::EndPlay(const EEndPlayReason::Type Reason)
{
	if (Cancel) *Cancel = true;
	Super::EndPlay(Reason);
}

UStaticMeshComponent* ASkMap::AddMesh(const TSharedPtr<FSkMeshData>& D, UMaterialInterface* M, bool bShadow)
{
	UStaticMesh* S = Sk::MakeMesh(D, M);
	if (!S) return nullptr;
	UStaticMeshComponent* C = NewObject<UStaticMeshComponent>(this);
	C->SetMobility(EComponentMobility::Movable);
	C->SetStaticMesh(S);
	C->SetCastShadow(bShadow);
	C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	C->SetGenerateOverlapEvents(false);
	C->SetupAttachment(RootComponent);
	C->RegisterComponent();
	return C;
}

UInstancedStaticMeshComponent* ASkMap::AddInstances(UStaticMesh* Mesh, UMaterialInterface* M, const FSkInstances& I, int32 From, int32 To, bool bShadow)
{
	if (To <= From || !Mesh) return nullptr;
	UInstancedStaticMeshComponent* C = NewObject<UInstancedStaticMeshComponent>(this);
	C->SetMobility(EComponentMobility::Movable);
	C->SetStaticMesh(Mesh);
	C->SetMaterial(0, M);
	C->SetCastShadow(bShadow);
	C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	C->SetGenerateOverlapEvents(false);
	C->bDisableCollision = true;
	C->SetNumCustomDataFloats(4);
	C->SetupAttachment(RootComponent);
	C->AddInstances(TArray<FTransform>(I.At.GetData() + From, To - From), false);
	C->SetCustomData(0, To - From - 1, TConstArrayView<float>(I.Colour.GetData() + From * 4, (To - From) * 4), false);
	C->RegisterComponent();
	return C;
}

void ASkMap::Setup(FSkFirst& F)
{
	Bake = F.Bake;
	const FJ& X = Bake->Index;
	const FJ T = Sk::Obj(X, TEXT("terrain")), Meta = Sk::Obj(X, TEXT("meta"));
	Terr.nx = Sk::Num(T, TEXT("nx")); Terr.nz = Sk::Num(T, TEXT("nz")); Terr.cell = Sk::Num(T, TEXT("cell"));
	Terr.x0 = Sk::Num(T, TEXT("x0")); Terr.z0 = Sk::Num(T, TEXT("z0")); Terr.lo = Sk::Num(T, TEXT("min")); Terr.exag = Sk::Num(T, TEXT("exag"), 1);
	Terr.h = MoveTemp(F.h);
	hw = Sk::Num(Meta, TEXT("w")) / 2; hh = Sk::Num(Meta, TEXT("h")) / 2;
	bool bVine = false; X->TryGetBoolField(TEXT("vine"), bVine);
	if (bVine)
	{
		Farm.R = Sk::Num(X, TEXT("vineShare"));
		const TArray<TSharedPtr<FJsonValue>>* R;
		if (X->TryGetArrayField(TEXT("rice"), R)) { Farm.G = (*R)[0]->AsNumber(); Farm.B = (*R)[1]->AsNumber(); }
	}
	Ground = Sk::Dyn(TEXT("M_Ground")); GroundEdge = Sk::Dyn(TEXT("M_GroundEdge")); FacadeEdge = Sk::Dyn(TEXT("M_FacadeEdge"));
	Ground->SetVectorParameterValue(TEXT("Farm"), Farm); GroundEdge->SetVectorParameterValue(TEXT("Farm"), Farm);
	Sk::Vec(GroundEdge, TEXT("Bounds"), -hw, -hh, hw, hh); Sk::Vec(FacadeEdge, TEXT("Bounds"), -hw, -hh, hw, hh);
	AddMesh(F.Skirt, Sk::Mat(TEXT("M_Plain")), false);
	const FJ Lm = Sk::Obj(X, TEXT("landmarks"));
	AddMesh(F.Solid, Sk::Mat(TEXT("M_Plain")));
	AddMesh(F.Glass, Sk::Mat(TEXT("M_Glass")), false);
	const TArray<TSharedPtr<FJsonValue>>* Tx;
	if (Lm && Lm->TryGetArrayField(TEXT("tex"), Tx)) for (int32 i = 0; i < Tx->Num(); i++)
	{
		UMaterialInstanceDynamic* M = Sk::Dyn(TEXT("M_Textured"));
		if (UTexture2D* P = Sk::Picture(Sk::Str((*Tx)[i]->AsObject(), TEXT("key")) + TEXT(".png"))) M->SetTextureParameterValue(TEXT("Tex"), P);
		AddMesh(F.Tex[i], M);
	}
	for (const TSharedPtr<FJsonValue>& V : X->GetArrayField(TEXT("chunks")))
	{
		FSkChunk& c = Chunks.AddDefaulted_GetRef();
		c.J = V->AsObject(); c.K = Sk::Num(c.J, TEXT("k")); c.Y = Sk::Num(c.J, TEXT("y"));
		const TArray<TSharedPtr<FJsonValue>>& r = c.J->GetArrayField(TEXT("rect"));
		c.Box = FBox2D(FVector2D(r[0]->AsNumber(), r[1]->AsNumber()), FVector2D(r[2]->AsNumber(), r[3]->AsNumber()));
		c.bEdge = c.Box.Min.X <= -hw + 1 || c.Box.Min.Y <= -hh + 1 || c.Box.Max.X >= hw - 1 || c.Box.Max.Y >= hh - 1;
		Todo.Add(Chunks.Num() - 1);
	}
	bLoaded = true;
}

double ASkMap::Dist(const FSkChunk& c, const FVector& p) const
{
	return FVector(p.X - FMath::Clamp(p.X, c.Box.Min.X, c.Box.Max.X), p.Y - c.Y, p.Z - FMath::Clamp(p.Z, c.Box.Min.Y, c.Box.Max.Y)).Size();
}

void ASkMap::Request(int32 i, bool bHi)
{
	(bHi ? HiWaiting : LoWaiting)++;
	Async(EAsyncExecution::ThreadPool, [B = Bake, J = Chunks[i].J, i, bHi, Q = Done, Stop = Cancel]()
	{
		if (*Stop) return;
		TSharedPtr<FSkLoaded> D = MakeShared<FSkLoaded>();
		D->Chunk = i; D->bHi = bHi;
		if (bHi)
		{
			D->A = B->Mesh(J, TEXT("hi")); D->B = B->Mesh(J, TEXT("gr"));
			if (const FJ C = Sk::Obj(J, TEXT("cars"))) D->Inst.Add(TEXT("cars"), B->Instances(C));
		}
		else
		{
			D->A = B->Mesh(J, TEXT("lo")); D->B = B->Mesh(J, TEXT("build"));
			D->Tex = B->Texture(Sk::Obj(J, TEXT("tex")));
			for (const TCHAR* k : { TEXT("trees"), TEXT("forest"), TEXT("cyp") }) if (const FJ C = Sk::Obj(J, k)) D->Inst.Add(k, B->Instances(C));
		}
		Q->Enqueue(D);
	});
}

void ASkMap::AddLo(FSkChunk& c, FSkLoaded& d)
{
	UMaterialInstanceDynamic* M = Sk::Dyn(TEXT("M_GroundFar"));
	M->SetVectorParameterValue(TEXT("Farm"), Farm);
	if (UTexture2D* T = Sk::MakeTexture(d.Tex)) M->SetTextureParameterValue(TEXT("Tex"), T);
	c.Lo = AddMesh(d.A, M, false);
	c.Build = AddMesh(d.B, c.bEdge ? (UMaterialInterface*)FacadeEdge : Sk::Mat(TEXT("M_Facade")));
	UMaterialInterface* F = Sk::Mat(TEXT("M_Foliage"));
	for (const TPair<FString, TSharedPtr<FSkInstances>>& P : d.Inst)
	{
		const bool bCyp = P.Key == TEXT("cyp");
		FSkTrees& t = c.Trees.AddDefaulted_GetRef();
		t.Lv = { Sk::Geo(bCyp ? TEXT("cyp_hi") : P.Key == TEXT("trees") ? TEXT("blob_hi") : TEXT("blob_mid"), F), Sk::Geo(bCyp ? TEXT("cyp_lo") : TEXT("blob_lo"), F), Sk::Geo(bCyp ? TEXT("cyp_far") : TEXT("blob_far"), F) };
		const int32 n = P.Value->At.Num(), f = P.Value->Far > 0 ? FMath::Min(P.Value->Far, n) : n;
		t.C.Add(AddInstances(t.Lv[2], F, *P.Value, 0, f, true));
		if (UInstancedStaticMeshComponent* r = AddInstances(t.Lv[2], F, *P.Value, f, n, true)) { r->SetVisibility(false); t.C.Add(r); }
	}
	Vis(c);
}

void ASkMap::Vis(FSkChunk& c)
{
	const bool v = !c.bHidden;
	auto S = [](UPrimitiveComponent* p, bool b) { if (p && p->GetVisibleFlag() != b) p->SetVisibility(b); };
	S(c.Lo, v && !c.Hi.Num()); S(c.Build, v); S(c.Cars, v && c.bNearCars);
	for (UStaticMeshComponent* h : c.Hi) S(h, v);
	for (FSkTrees& t : c.Trees) for (int32 k = 0; k < t.C.Num(); k++) S(t.C[k], v && (!k || t.At < 2));
}

void ASkMap::AddHi(FSkChunk& c, FSkLoaded& d)
{
	UMaterialInterface* M = c.bEdge ? GroundEdge : Ground;
	if (UStaticMeshComponent* a = AddMesh(d.A, M, false)) c.Hi.Add(a);
	if (UStaticMeshComponent* b = AddMesh(d.B, M, false)) c.Hi.Add(b);
	if (const TSharedPtr<FSkInstances>* I = d.Inst.Find(TEXT("cars"))) c.Cars = AddInstances(Sk::Geo(TEXT("car")), Sk::Mat(TEXT("M_Cars")), **I, 0, (*I)->At.Num(), false);
	Vis(c);
}

void ASkMap::Update(const FVector& Cam)
{
	if (!bLoaded && First.IsReady()) { const TSharedPtr<FSkFirst> F = First.Get(); First.Reset(); if (F) Setup(*F); return; }
	if (!bLoaded) return;
	if (Todo.Num() && !LoWaiting) Todo.Sort([&](int32 a, int32 b) { return Dist(Chunks[a], Cam) > Dist(Chunks[b], Cam); });
	while (Todo.Num() && LoWaiting < (bLite ? 6 : 24)) Request(Todo.Pop(), false);
	const double T0 = FPlatformTime::Seconds(), Budget = bLite ? 0.002 : bComplete || bCalm ? 0.004 : 0.02;
	TSharedPtr<FSkLoaded> D;
	while (FPlatformTime::Seconds() - T0 < Budget && Done->Dequeue(D))
	{
		FSkChunk& c = Chunks[D->Chunk];
		if (D->bHi) { HiWaiting--; c.bHiWaiting = false; AddHi(c, *D); }
		else { LoWaiting--; NumLo++; AddLo(c, *D); }
	}
	bComplete = NumLo == Chunks.Num();
	if (T0 > LodAt) { LodAt = T0 + 0.08; Lod(Cam); }
}

void ASkMap::Lod(const FVector& Cam)
{
	TArray<TPair<double, int32>> Want;
	UMaterialInterface* Near = Sk::Mat(TEXT("M_FoliageNear")), *Far = Sk::Mat(TEXT("M_Foliage"));
	const bool bSwap = bNearNow != bNearTrees; bNearNow = bNearTrees;
	for (int32 i = 0; i < Chunks.Num(); i++)
	{
		FSkChunk& c = Chunks[i];
		const double d = Dist(c, Cam) / Detail;
		bool bVis = false;
		const int32 at = d < TREES_HI ? 0 : d < TREES_LO ? 1 : 2;
		for (FSkTrees& t : c.Trees) if (t.At != at)
		{
			t.At = at;
			for (UInstancedStaticMeshComponent* k : t.C) if (k) { k->SetStaticMesh(t.Lv[at]); if (bNearTrees) k->SetMaterial(0, at ? Far : Near); }
			bVis = true;
		}
		if (bSwap) for (FSkTrees& t : c.Trees) for (UInstancedStaticMeshComponent* k : t.C) if (k) k->SetMaterial(0, bNearTrees && t.At == 0 ? Near : Far);
		if (c.bNearCars != d < TREES_HI) { c.bNearCars = d < TREES_HI; bVis = true; }
		if (bVis) Vis(c);
		if (d < GROUND && !bLite) { if (!c.Hi.Num() && !c.bHiWaiting) Want.Emplace(d, i); }
		else if (c.Hi.Num() && d > GROUND * 1.25)
		{
			for (UStaticMeshComponent* h : c.Hi) h->DestroyComponent();
			c.Hi.Empty();
			if (c.Cars) { c.Cars->DestroyComponent(); c.Cars = nullptr; }
			Vis(c);
		}
	}
	Want.Sort([](const TPair<double, int32>& a, const TPair<double, int32>& b) { return a.Key < b.Key; });
	for (const TPair<double, int32>& w : Want)
	{
		if (HiWaiting >= 8) break;
		Chunks[w.Value].bHiWaiting = true;
		Request(w.Value, true);
	}
}
