// The app: starts everything, owns the camera, reads the input, switches maps and modes (src/main.ts).
// Test run: Tools/run.sh -city=ohrid -view=center -mode=jet -time=night -weather=rain -after=4 -shot=/tmp/x.png
#pragma once
#include "SkFlight.h"
#include "SkGames.h"
#include "SkHop.h"
#include "SkLife.h"
#include "SkLook.h"
#include "SkOrbit.h"
#include "SkSound.h"
#include "SkUi.h"
#include "SkWalk.h"
#include "GameFramework/Actor.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/PlayerController.h"
#include "SkApp.generated.h"

class ACameraActor;
class ASkMap;

UCLASS()
class ASkGameMode : public AGameModeBase
{
	GENERATED_BODY()
public:
	ASkGameMode();
	virtual void StartPlay() override;
};

UCLASS()
class ASkController : public APlayerController
{
	GENERATED_BODY()
public:
	ASkController();
};

UCLASS()
class ASkApp : public AActor
{
	GENERATED_BODY()
public:
	ASkApp();
	virtual void BeginPlay() override;
	virtual void Tick(float Dt) override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;
	/** the camera, in web metres; Fov is vertical */
	void Place(const FVector& InEye, const FVector& At, const FVector& Up = FVector(0, 1, 0), double InFov = 28);
	/** a point as a share of the window; false behind the camera */
	bool Project(const FVector& p, FVector2D& Frac) const;
	/** the ray under a pixel */
	bool Ray(const FVector2D& Screen, FVector& O, FVector& N) const;
	bool GroundAt(const FVector2D& Screen, double Y, FVector& Out) const;
	FVector2D Viewport() const;
	bool HasBuses() const;
	/** the F-15 has flown into the next map: everything moves into its frame */
	void Entered(ASkMap* M, const FSkPlace& Moved);

	FSkLook Look;
	FSkOrbit Orbit;
	FSkUi Ui;
	FSkSound Sound;
	FSkHop Hop;
	FSkCountryView Country;
	FSkRockets Rockets;
	FSkEject Eject;
	TUniquePtr<FSkFlight> Flight; TUniquePtr<FSkLife> Life; TUniquePtr<FSkSurface> Surface; TUniquePtr<FSkDrive> Drive; TUniquePtr<FSkWalk> Walk; TUniquePtr<FSkRace> Race; TUniquePtr<FSkFire> Fire;
	UPROPERTY() TObjectPtr<ASkMap> Map;
	UPROPERTY() TObjectPtr<ACameraActor> Cam;
	UPROPERTY() TObjectPtr<ASkStage> FlightStage; // the planes: kept from map to map
	UPROPERTY() TObjectPtr<ASkStage> MapStage; // what belongs to this map
	UPROPERTY() TObjectPtr<ASkStage> Kept; // rockets
	FVector Eye = FVector::ZeroVector; FVector2D PlaneSpot = FVector2D::ZeroVector;
	FString Mode = TEXT("map"); // map, fly, eject, drive, walk, country
	bool bRacing = false, bFiring = false, bJet = false;
private:
	struct FPad { double lx = 0, ly = 0, rx = 0, ry = 0, lt = 0, rt = 0; bool lb = false, rb = false, a = false, b = false, x = false, y = false, start = false, bFlick = false; };
	void Open(const FString& Id, const FString& View = FString());
	void Load();
	void MakeParts();
	void DropParts(bool bKeepFlight);
	void Leave();
	void ToMap(const FVector& p, double d);
	void StartFlight(const FVector* At = nullptr, const double* Yaw = nullptr);
	void StopFlight(bool bToMap = true);
	void StartRace();
	void Games();
	void Game(const FString& k);
	void EjectPilot();
	bool StartDrive(const FVector* At = nullptr, const double* Yaw = nullptr);
	void StopDrive(bool bResume = true);
	void StartWalk(const FVector* At = nullptr);
	void StopWalk();
	void WalkAction();
	void OpenCountry();
	void CloseCountry();
	void Huds();
	void Pressed(const FString& w);
	bool IsOn(const FString& w) const;
	void Cycle(const FString& k);
	void Labels();
	void Quality();
	void Govern(double Dt);
	void North();
	void Grab(bool b);
	void Keys();
	void MapInput(double Dt, double x, double y);
	void CountryInput(double Dt);
	void Steer(double Dt);
	FPad ReadPad() const;
	bool Down(const FKey& K) const;
	bool Hit(const FKey& K) const;
	void Fly(double Dt);
	void EjectFrame(double Dt);
	void WalkFrame(double Dt);
	void DoRockets(double Dt, bool bFire);
	void Heat();
	void Sounds(double Dt, double Dist);
	void TestMode();
	void Auto();
	void Shoot(double Dt);
	bool Hand(const FString& w);
	/** every sound into a WAV, without playing any */
	void SoundTest();
	double Ground(double x, double z) const;
	FJ Spec() const;
	APlayerController* PC() const;

	FVector CF, CR, CU; double TanV = 0.25, Aspect = 1.6, CamDist = 600;
	FVector2D Mouse = FVector2D::ZeroVector, PressAt = FVector2D(-1e9);
	bool bHeldMouse = false, bGrab = false, bReady = false, bResume = false, bRunToggle = false, bLive = true, bNames = true, bFps = false, bSmooth = true, bLess = false, bInk = true, bDragged = false;
	FString Quality_ = TEXT("auto"), Pending, PendingView, SaveTime, SaveWeather, SaveSeason; int32 QLevel = 0, PendingIn = 0;
	double SlowT = 0, FastT = 0, ShareT = 0, ShotT = 0; FPad Pad, Was;
	bool bCrash = false; FVector CrashV = FVector::ZeroVector, CrashP = FVector::ZeroVector; double CrashSpin = 0;
	struct { int32 Out = 0, Fires = 0, Ring = 0, Pop = 0; bool bEnd = false; double Near = 0; } Heard;
	FVector Tips[2]; bool bTips = false;
	// test runs
	FString TestDo, Test, Hold, SoundFile; bool bAuto = false, bHandDown = false; double TestYaw = 1e9, TestT = 0; TArray<TPair<double, FString>> Do;
	FString Shot; double After = 1.3, Waited = 0; int32 ShotStage = 0, Frame = 0; TArray<double> Frames;
	double LastFrame = 0, LoadT = 0, FpsT = 0; int32 FpsN = 0;
};
