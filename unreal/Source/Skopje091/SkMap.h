// One map: terrain heights, monuments, places first, then every chunk from afar, then the detailed ground near the camera.
// Data are read and prepared on worker threads; a few milliseconds of them are added per frame.
#pragma once
#include "SkKit.h"
#include "Async/Future.h"
#include "Containers/Queue.h"
#include "GameFramework/Actor.h"
#include "SkMap.generated.h"

/** the height grid: the exact height of the drawn terrain (cells split along the mesh's diagonal) */
struct FSkTerr
{
	int32 nx = 0, nz = 0; double cell = 10, x0 = 0, z0 = 0, lo = 0, exag = 1;
	TArray<uint16> h;
	double V(int32 i, int32 j) const { return h[j * nx + i] * 0.1 * exag; }
	double At(double x, double z) const;
};

USTRUCT()
struct FSkTrees
{
	GENERATED_BODY()
	UPROPERTY() TArray<TObjectPtr<UInstancedStaticMeshComponent>> C; // the far share, the rest
	UPROPERTY() TArray<TObjectPtr<UStaticMesh>> Lv;
	int32 At = 2;
};

USTRUCT()
struct FSkChunk
{
	GENERATED_BODY()
	FJ J;
	int32 K = 0;
	FBox2D Box = FBox2D(ForceInit);
	double Y = 0;
	bool bEdge = false, bHiWaiting = false, bHidden = false, bNearCars = true;
	UPROPERTY() TObjectPtr<UStaticMeshComponent> Lo;
	UPROPERTY() TObjectPtr<UStaticMeshComponent> Build;
	UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Hi;
	UPROPERTY() TObjectPtr<UInstancedStaticMeshComponent> Cars;
	UPROPERTY() TArray<FSkTrees> Trees;
};

/** a chunk's data on their way from a worker to the game */
struct FSkLoaded
{
	int32 Chunk = 0; bool bHi = false;
	TSharedPtr<FSkMeshData> A, B;
	TSharedPtr<FSkTexData> Tex;
	TMap<FString, TSharedPtr<FSkInstances>> Inst;
};

/** what a map needs before its chunks, read and unpacked at once (on a worker for the maps ahead of the jet) */
struct FSkFirst
{
	TSharedPtr<FSkBake> Bake; TArray<uint16> h;
	TSharedPtr<FSkMeshData> Skirt, Solid, Glass; TArray<TSharedPtr<FSkMeshData>> Tex;
	static TSharedPtr<FSkFirst> Read(const FString& Id, bool bAll = false);
};

UCLASS()
class ASkMap : public AActor
{
	GENERATED_BODY()
public:
	ASkMap();
	void Start(const FString& InId, bool bInLite = false);
	void Update(const FVector& Cam); // web metres, relative to this map
	void Show(FSkChunk& c, bool b) { if (c.bHidden == b) { c.bHidden = !b; Vis(c); } }
	/** where this map lies in the frame of the one being flown over */
	void Place(const FSkPlace& p) { At = p; SetActorTransform(p.To()); }
	FSkPlace At;
	bool bCalm = false; // flying: add little per frame
	bool bNearTrees = false; // leave out the tree the camera stands in
	double Stamp = 0; bool bCut = false; // for SkHop
	double Dist(const FSkChunk& c, const FVector& Cam) const;
	bool Settled() const { return bComplete && HiWaiting == 0; }
	double Progress() const { return bLoaded ? 0.1 + 0.9 * NumLo / FMath::Max(1, Chunks.Num()) : 0.05; }

	FString Id;
	TSharedPtr<FSkBake> Bake;
	FSkTerr Terr;
	double hw = 0, hh = 0;
	bool bLoaded = false, bComplete = false, bLite = false;
	double Detail = 1;
	UPROPERTY() TArray<FSkChunk> Chunks;

	UStaticMeshComponent* AddMesh(const TSharedPtr<FSkMeshData>& D, UMaterialInterface* M, bool bShadow = true);
	UInstancedStaticMeshComponent* AddInstances(UStaticMesh* Mesh, UMaterialInterface* M, const FSkInstances& I, int32 From, int32 To, bool bShadow);
private:
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;
	void Setup(FSkFirst& F);
	TFuture<TSharedPtr<FSkFirst>> First;
	void AddLo(FSkChunk& c, FSkLoaded& d);
	void AddHi(FSkChunk& c, FSkLoaded& d);
	void Lod(const FVector& Cam);
	void Vis(FSkChunk& c);
	bool bNearNow = false;
	void Request(int32 i, bool bHi);
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Ground;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> GroundEdge;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> FacadeEdge;
	FLinearColor Farm = FLinearColor(0, 0, 0, 0);
	TSharedPtr<TQueue<TSharedPtr<FSkLoaded>, EQueueMode::Mpsc>> Done;
	TSharedPtr<TAtomic<bool>> Cancel;
	TArray<int32> Todo;
	int32 LoWaiting = 0, HiWaiting = 0, NumLo = 0;
	double LodAt = 0;
};
