#include "SkApp.h"
#include "SkMap.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/World.h"
#include "Framework/Application/SlateApplication.h"
#include "HAL/IConsoleManager.h"
#include "HAL/PlatformApplicationMisc.h"
#include "Internationalization/Culture.h"
#include "Internationalization/Internationalization.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Parse.h"
#include "RHI.h"
#include "UnrealClient.h"

DEFINE_LOG_CATEGORY_STATIC(LogSk, Log, All);
static const double QShare[4] = { 100, 80, 65, 50 }; // the governor's share of the pixels

ASkGameMode::ASkGameMode() { DefaultPawnClass = nullptr; HUDClass = nullptr; PlayerControllerClass = ASkController::StaticClass(); }
void ASkGameMode::StartPlay() { Super::StartPlay(); GetWorld()->SpawnActor<ASkApp>(); }
ASkController::ASkController() { bShowMouseCursor = true; bAutoManageActiveCameraTarget = false; }

ASkApp::ASkApp() { PrimaryActorTick.bCanEverTick = true; PrimaryActorTick.TickGroup = TG_PrePhysics; }
APlayerController* ASkApp::PC() const { return GetWorld()->GetFirstPlayerController(); }
FJ ASkApp::Spec() const { return Sk::Obj(Sk::Obj(Sk::App(), TEXT("cities")), Map ? *Map->Id : TEXT("skopje")); }
bool ASkApp::HasBuses() const { bool b = false; const FJ s = Spec(); if (s) s->TryGetBoolField(TEXT("buses"), b); return b; }
double ASkApp::Ground(double x, double z) const { return Hop.bOn ? Hop.Height(x, z) : Map ? Map->Terr.At(x, z) : 0; }

void ASkApp::BeginPlay()
{
	Super::BeginPlay();
	Cam = GetWorld()->SpawnActor<ACameraActor>();
	Cam->GetCameraComponent()->bConstrainAspectRatio = false;
	Cam->GetCameraComponent()->PostProcessBlendWeight = 0;
	if (APlayerController* P = PC()) { P->SetViewTarget(Cam); FInputModeGameAndUI M; M.SetHideCursorDuringCapture(false); P->SetInputMode(M); }
	const TCHAR* C = FCommandLine::Get();
	FString S, City, View;
	FParse::Value(C, TEXT("shot="), Shot); FParse::Value(C, TEXT("after="), After); FParse::Value(C, TEXT("mode="), Test); FParse::Value(C, TEXT("hold="), Hold, false); FParse::Value(C, TEXT("yaw="), TestYaw); FParse::Value(C, TEXT("soundfile="), SoundFile); bAuto = FParse::Param(C, TEXT("auto"));
	if (FParse::Value(C, TEXT("do="), S, false)) { TArray<FString> L; S.ParseIntoArray(L, TEXT(",")); for (const FString& e : L) { FString a, b; if (e.Split(TEXT("@"), &a, &b)) Do.Emplace(FCString::Atod(*b), a); } }
	FSkPrefs::bFrozen = !Shot.IsEmpty();
	const bool bTest = FSkPrefs::bFrozen;
	auto Txt = [&](const TCHAR* k, const FString& d) { return bTest ? d : FSkPrefs::Txt(k, d); };
	auto On = [&](const TCHAR* k, bool d) { return bTest ? d : FSkPrefs::On(k, d); };
	const FString Loc = FInternationalization::Get().GetDefaultLanguage()->GetTwoLetterISOLanguageName();
	FSkUi::Lang = Txt(TEXT("lang"), bTest || Loc == TEXT("mk") || Loc == TEXT("bg") ? TEXT("mk") : Sk::Obj(Sk::Obj(Sk::App(), TEXT("str")), *Loc) ? *Loc : TEXT("en"));
	FParse::Value(C, TEXT("lang="), FSkUi::Lang);
	bRacing = On(TEXT("race"), false); bFiring = !bRacing && On(TEXT("fire"), false); bJet = !bRacing && !bFiring && On(TEXT("jet"), false);
	bNames = On(TEXT("names"), true); bSmooth = On(TEXT("smooth"), true); bLess = On(TEXT("less"), false); Quality_ = Txt(TEXT("quality"), TEXT("auto")); Orbit.bInvert = On(TEXT("invert"), false);
	Look.Init(GetWorld());
	const int32 Mo = FDateTime::Now().GetMonth(); const TCHAR* Se[12] = { TEXT("winter"), TEXT("winter"), TEXT("spring"), TEXT("spring"), TEXT("spring"), TEXT("summer"), TEXT("summer"), TEXT("summer"), TEXT("autumn"), TEXT("autumn"), TEXT("autumn"), TEXT("winter") };
	FString T = TEXT("day"), Wt = Txt(TEXT("weather"), !bTest && (Mo == 12 || Mo < 3) ? TEXT("vodno") : TEXT("clear")), Sn = Txt(TEXT("season"), bTest ? TEXT("summer") : Se[Mo - 1]);
	FParse::Value(C, TEXT("time="), T); FParse::Value(C, TEXT("weather="), Wt); FParse::Value(C, TEXT("season="), Sn);
	Look.SetTime(T, true); Look.SetWeather(Wt, true); Look.SetSeason(Sn, true);
	Kept = GetWorld()->SpawnActor<ASkStage>(); Rockets.Init(Kept); Rockets.Ground = [this](double x, double z) { return Ground(x, z); };
	Eject.Init(this); Eject.Ground = Rockets.Ground;
	Hop.Init(this);
	Ui.Pressed = [this](const FString& w) { Pressed(w); }; Ui.On = [this](const FString& w) { return IsOn(w); };
	Ui.Init(this);
	Sound.bOn = On(TEXT("sound"), true); Sound.Init(GetWorld());
	Quality();
	City = Txt(TEXT("city"), TEXT("skopje")); FParse::Value(C, TEXT("city="), City); FParse::Value(C, TEXT("view="), View);
	if (!FSkBake::Has(City) || !Sk::Obj(Sk::Obj(Sk::App(), TEXT("cities")), *City)) City = TEXT("skopje");
	Open(City, View);
}

void ASkApp::EndPlay(const EEndPlayReason::Type Reason)
{
	Sound.End(); Ui.End(); Fire.Reset(); Race.Reset(); Walk.Reset(); Drive.Reset(); Surface.Reset(); Life.Reset(); Flight.Reset();
	Sk::Shutdown(); Super::EndPlay(Reason);
}

// ---------------------------------------------------------------- the camera
FVector2D ASkApp::Viewport() const
{
	FVector2D S(1600, 1000);
	if (GEngine && GEngine->GameViewport) GEngine->GameViewport->GetViewportSize(S);
	return S.X > 0 && S.Y > 0 ? S : FVector2D(1600, 1000);
}
void ASkApp::Place(const FVector& InEye, const FVector& At, const FVector& Up, double InFov)
{
	const FVector2D S = Viewport();
	Eye = InEye; CF = (At - InEye).GetSafeNormal(); CR = (CF ^ Up).GetSafeNormal(); CU = CR ^ CF; Aspect = S.X / S.Y; TanV = FMath::Tan(FMath::DegreesToRadians(InFov) / 2); CamDist = FVector::Dist(At, InEye);
	Cam->SetActorLocationAndRotation(U(InEye), FRotationMatrix::MakeFromXZ(UDir(CF), UDir(CU)).Rotator());
	UCameraComponent* C = Cam->GetCameraComponent();
	C->SetAspectRatio(Aspect);
	C->SetFieldOfView(FMath::RadiansToDegrees(2 * FMath::Atan(TanV * Aspect)));
}
bool ASkApp::Project(const FVector& p, FVector2D& F) const
{
	const FVector d = p - Eye; const double z = d | CF;
	if (z < 0.05) return false;
	F = FVector2D(0.5 + (d | CR) / (z * TanV * Aspect) / 2, 0.5 - (d | CU) / (z * TanV) / 2);
	return true;
}
bool ASkApp::Ray(const FVector2D& P, FVector& O, FVector& N) const
{
	const FVector2D f = P / Viewport() * 2 - FVector2D(1); O = Eye; N = (CF + CR * f.X * TanV * Aspect - CU * f.Y * TanV).GetSafeNormal();
	return true;
}
bool ASkApp::GroundAt(const FVector2D& P, double Y, FVector& Out) const
{
	FVector o, n; Ray(P, o, n);
	if (n.Y > -1e-4) return false;
	Out = o + n * ((Y - o.Y) / n.Y);
	return true;
}

// ---------------------------------------------------------------- maps
void ASkApp::Open(const FString& Id, const FString& View)
{
	if (!FSkBake::Has(Id)) { Ui.Say(TEXT("load"), TEXT("unreal/Tools/build-maps.sh ") + Id); return; }
	Leave(); Hop.End(); Rockets.Clear(); DropParts(false);
	bReady = false; Mode = TEXT("map"); Pending = Id; PendingView = View; PendingIn = 3; // the loader is drawn first
	Ui.Close(); Ui.SetCity(Id); Ui.Loading(0.03); Huds();
}
void ASkApp::Load()
{
	const FString Id = Pending; Pending.Empty(); LoadT = FPlatformTime::Seconds();
	if (Map) { Map->Destroy(); Map = nullptr; if (GEngine) GEngine->ForceGarbageCollection(true); }
	Map = GetWorld()->SpawnActor<ASkMap>();
	Map->Detail = QLevel > 1 ? 0.8 : 1;
	Map->Start(Id);
	Orbit.Map = Map;
	if (!Map->bLoaded) { UE_LOG(LogSk, Error, TEXT("091: no baked map %s"), *Id); return; }
	FSkPrefs::Put(TEXT("city"), Id);
	const FJ Views = Sk::Obj(Map->Bake->Index, TEXT("views")); FJ V = Sk::Obj(Views, PendingView.IsEmpty() ? TEXT("center") : *PendingView);
	if (!V && Views && Views->Values.Num()) V = Views->Values.CreateConstIterator().Value()->AsObject();
	if (V) Orbit.Go(FSkOrbit::FromJson(V), true);
	const TCHAR* C = FCommandLine::Get();
	if (FSkPrefs::bFrozen) { FParse::Value(C, TEXT("dist="), Orbit.V.D); FParse::Value(C, TEXT("polar="), Orbit.V.Polar); FParse::Value(C, TEXT("az="), Orbit.V.Az); FString a, x, z; if (FParse::Value(C, TEXT("at="), a, false) && a.Split(TEXT(","), &x, &z)) { Orbit.V.T.X = FCString::Atod(*x); Orbit.V.T.Z = FCString::Atod(*z); } }
	const double T0 = FPlatformTime::Seconds(); MakeParts(); Quality();
	UE_LOG(LogSk, Display, TEXT("LOAD %s start %.2f s, parts %.2f s"), *Id, T0 - LoadT, FPlatformTime::Seconds() - T0);
	Place(Orbit.Eye(), Orbit.V.T);
	if (!Test.IsEmpty()) { TestMode(); Test.Empty(); }
}
void ASkApp::MakeParts()
{
	const FJ& X = Map->Bake->Index;
	const TArray<TSharedPtr<FJsonValue>>* Ps; if (X->TryGetArrayField(TEXT("planeSpot"), Ps) && Ps->Num() > 1) PlaneSpot = FVector2D((*Ps)[0]->AsNumber(), (*Ps)[1]->AsNumber());
	MapStage = GetWorld()->SpawnActor<ASkStage>();
	Life = MakeUnique<FSkLife>(Map, &Look); Life->bThin = bLess; Life->bLive = bLive;
	Surface = MakeUnique<FSkSurface>(Map);
	if (!Flight)
	{
		FlightStage = GetWorld()->SpawnActor<ASkStage>(); Flight = MakeUnique<FSkFlight>(); Flight->Init(this, Map->Id);
		Flight->Ground = Rockets.Ground; Flight->EdgeOpen = [this](double x, double z) { return Hop.bOn && Hop.Open(x, z, Flight->Yaw); };
	}
	Flight->bInvert = FSkPrefs::On(TEXT("invertPlane"), true); Flight->hw = Map->hw; Flight->hh = Map->hh;
	Drive = MakeUnique<FSkDrive>(); Drive->Init(this, Surface.Get());
	Walk = MakeUnique<FSkWalk>(); Walk->Init(this, Map, Life.Get(), Surface.Get()); Walk->bInvert = Orbit.bInvert;
	bReady = true;
}
void ASkApp::DropParts(bool bKeepFlight)
{
	Fire.Reset(); Race.Reset(); Walk.Reset(); Drive.Reset(); Surface.Reset(); Life.Reset();
	if (MapStage) { MapStage->Destroy(); MapStage = nullptr; }
	if (!bKeepFlight) { Flight.Reset(); if (FlightStage) { FlightStage->Destroy(); FlightStage = nullptr; } }
}
void ASkApp::Entered(ASkMap* M, const FSkPlace& Moved)
{
	Map = M; Orbit.Map = M; Flight->Shift(Moved); Orbit.V.T = Flight->Pos; Rockets.Clear();
	const double T0 = FPlatformTime::Seconds(); DropParts(true); const double T1 = FPlatformTime::Seconds(); MakeParts();
	UE_LOG(LogSk, Display, TEXT("ENTER %s: old parts %.0f ms, new %.0f ms"), *M->Id, (T1 - T0) * 1000, (FPlatformTime::Seconds() - T1) * 1000);
	Ui.SetCity(M->Id); bTips = false; FSkPrefs::Put(TEXT("city"), M->Id); Look.Set(4, Look.Tint, 0);
}

// ---------------------------------------------------------------- modes
void ASkApp::Leave()
{
	if (Mode == TEXT("fly") || Mode == TEXT("eject")) StopFlight(false);
	else if (Mode == TEXT("drive")) StopDrive(false);
	else if (Mode == TEXT("walk")) StopWalk();
	else if (Mode == TEXT("country")) CloseCountry();
	bResume = false;
}
void ASkApp::ToMap(const FVector& p, double d)
{
	Mode = TEXT("map"); const FVector v = Eye - p; const double x = FMath::Clamp(p.X, -Map->hw, Map->hw), z = FMath::Clamp(p.Z, -Map->hh, Map->hh);
	Orbit.bGoing = false; Orbit.V.T = FVector(x, Map->Terr.At(x, z), z); Orbit.V.D = d; Orbit.V.Az = FMath::Atan2(v.X, v.Z); Orbit.V.Polar = FMath::Clamp(FMath::Acos(FMath::Clamp(v.GetSafeNormal().Y, -1.0, 1.0)), 0.5, 1.25);
	Huds();
}
void ASkApp::StartFlight(const FVector* At, const double* Yaw)
{
	if (!bReady || Mode != TEXT("map")) return;
	Ui.Close(); Ui.bHelp = false; Mode = TEXT("fly"); Ui.Held.Empty(); Heard = {}; bTips = false;
	Flight->SetFire(bFiring); Flight->SetJet(bJet);
	if (bJet) Hop.Begin(Map);
	if (bRacing) StartRace(); else Flight->Start(At ? *At : Orbit.V.T, Yaw ? *Yaw : -Orbit.V.Az);
	Games(); Huds();
}
void ASkApp::StopFlight(bool bToMap)
{
	const FVector p = Mode == TEXT("eject") ? Eject.Pos : Flight->Pos;
	Flight->Stop(); Flight->SetFire(false); Flight->SetJet(false); Eject.Stop(); bCrash = false; Rockets.Clear(); Hop.End(); Look.Set(19, FVector(0), 0);
	if (Race) Race->Show(false);
	if (Fire) Fire->Stop();
	Heard = {}; ToMap(p, 700);
	if (bToMap && bResume) { bResume = false; StartWalk(); } else bResume = false;
}
void ASkApp::StartRace()
{
	if (!Race) Race = MakeUnique<FSkRace>(Map);
	Race->Reset(); Race->Show(true); Heard = {}; Ui.bResult = false;
	if (Race->Rings.Num()) { const FVector r = Race->Rings[0].p; Flight->Start(FVector(r.X, r.Y - 230, r.Z + 900), 0); }
}
void ASkApp::Games()
{
	FSkPrefs::PutOn(TEXT("race"), bRacing); FSkPrefs::PutOn(TEXT("fire"), bFiring); FSkPrefs::PutOn(TEXT("jet"), bJet);
	if (Mode != TEXT("fly")) return;
	if (bFiring && !Fire) { Fire = MakeUnique<FSkFire>(Map, Life.Get(), &Look); Fire->PutOut = [this] { Flight->Celebrate(); }; }
	if (Race) Race->Show(bRacing);
	if (Flight->bFire != bFiring) Flight->SetFire(bFiring);
	if (Flight->bJet != bJet) Flight->SetJet(bJet);
	if (Fire && bFiring && !Fire->bOn) Fire->Start(Flight->Pos, Flight->Yaw); else if (Fire && !bFiring && Fire->bOn) Fire->Stop();
	if (bJet && !Hop.bOn) Hop.Begin(Map); else if (!bJet && Hop.bOn) Hop.End();
	if (!bJet) Look.Set(19, FVector(0), 0);
	Huds();
}
void ASkApp::Game(const FString& k)
{
	bRacing = k == TEXT("race") && !bRacing; bFiring = k == TEXT("fire") && !bFiring; bJet = k == TEXT("jet") && !bJet;
	Games(); if (bRacing && Mode == TEXT("fly")) StartRace();
}
void ASkApp::EjectPilot()
{
	if (Mode != TEXT("fly") || !Flight->bJet) return;
	Mode = TEXT("eject"); CrashV = Flight->Fwd() * Flight->Speed; Eject.Start(Flight->Pos, CrashV, Flight->Yaw); bCrash = true; CrashP = Flight->Pos; CrashSpin = 0;
	Flight->Flames(false); Flight->bActive = false; Look.Set(19, FVector(0), 0); Sound.Play(TEXT("launch")); Huds();
}
bool ASkApp::StartDrive(const FVector* At, const double* Yaw)
{
	if (!bReady || Mode != TEXT("map") || !HasBuses() || !Drive->Start(At ? *At : Orbit.V.T, Yaw ? *Yaw : -Orbit.V.Az)) return false;
	Ui.Close(); Ui.bHelp = false; Mode = TEXT("drive"); Ui.Held.Empty(); Huds(); return true;
}
void ASkApp::StopDrive(bool b) { const FVector p = Drive->Pos; Drive->Stop(); ToMap(p, 450); if (b && bResume) { bResume = false; StartWalk(); } else bResume = false; }
void ASkApp::StartWalk(const FVector* At)
{
	if (!bReady || Mode != TEXT("map")) return;
	Ui.Close(); Ui.bHelp = false; Mode = TEXT("walk"); bRunToggle = false; Walk->Start(At ? *At : Orbit.V.T, -Orbit.V.Az);
	Flight->Park(true, FVector(PlaneSpot.X, Map->Terr.At(PlaneSpot.X, PlaneSpot.Y) + 2.5, PlaneSpot.Y)); Huds();
}
void ASkApp::StopWalk() { const FVector p = Walk->Pos; Walk->Stop(); Flight->Park(false, p); Grab(false); ToMap(p, 290); Orbit.V.Polar = 0.98; }
void ASkApp::WalkAction()
{
	const FString a = Walk->Action();
	if (a == TEXT("bus"))
	{
		const FSkBusAt b = Life->NearestBus(Walk->Pos.X, Walk->Pos.Z, 12); const FVector p(b.x, 0, b.z); StopWalk();
		if (StartDrive(&p, &b.Yaw)) bResume = true; else StartWalk(&p);
	}
	else if (a == TEXT("plane")) { StopWalk(); const FVector p(PlaneSpot.X, Map->Terr.At(PlaneSpot.X, PlaneSpot.Y), PlaneSpot.Y); const double y = 0; StartFlight(&p, &y); bResume = true; }
	else if (!a.IsEmpty()) { Walk->Act(a); if (a == TEXT("bark")) Sound.Play(TEXT("bark")); }
}
void ASkApp::OpenCountry()
{
	if (Mode == TEXT("country") || !bReady) return;
	Leave(); Ui.Close(); if (!Country.bMade) Country.Init(this);
	Mode = TEXT("country"); SaveTime = Look.Time; SaveWeather = Look.Weather; SaveSeason = Look.Season;
	Look.bHazeOwn = true; Look.CloudShade = 0; Look.SetTime(TEXT("day"), true); Look.SetWeather(TEXT("clear"), true); Look.SetSeason(TEXT("summer"), true);
	Map->SetActorHiddenInGame(true); Life->Show(false); Country.Show(true); Country.Home(); Huds();
}
void ASkApp::CloseCountry()
{
	Mode = TEXT("map"); Country.Show(false); Map->SetActorHiddenInGame(false); Life->Show(true);
	Look.bHazeOwn = false; Look.CloudShade = 0.62; Look.HazeRange = FVector2D(4000, 26000); Look.SetTime(SaveTime, true); Look.SetWeather(SaveWeather, true); Look.SetSeason(SaveSeason, true); Huds();
}
void ASkApp::Huds()
{
	Ui.bNav = Ui.bResult = Ui.bInfo = Ui.bBus = false;
	for (const TCHAR* k : { TEXT("stats"), TEXT("game"), TEXT("warn"), TEXT("next"), TEXT("flash"), TEXT("wflash"), TEXT("act"), TEXT("who"), TEXT("busdist") }) Ui.Say(k, FString());
	const FString Inv = Flight && Flight->bInvert ? TEXT(".inv") : TEXT("");
	Ui.Say(TEXT("keys"), Mode == TEXT("drive") ? FSkUi::T(TEXT("drive.keys")) : Mode == TEXT("walk") ? FSkUi::T(TEXT("walk.keys")) : Mode == TEXT("fly") ? FSkUi::T((bFiring ? TEXT("fire.keys") : bJet ? TEXT("jet.keys") : TEXT("fly.keys")) + Inv) : FString());
	Labels();
}

// ---------------------------------------------------------------- pressed buttons, settings
bool ASkApp::IsOn(const FString& w) const
{
	if (w == TEXT("live")) return bLive; if (w == TEXT("names")) return bNames; if (w == TEXT("sound")) return Sound.bOn; if (w == TEXT("fps")) return bFps; if (w == TEXT("ink")) return bInk; if (w == TEXT("smooth")) return bSmooth;
	if (w == TEXT("stream")) return FSkPrefs::On(TEXT("stream")); if (w == TEXT("traffic")) return bLess; if (w == TEXT("invert")) return Orbit.bInvert; if (w == TEXT("invertPlane")) return FSkPrefs::On(TEXT("invertPlane"), true);
	if (w == TEXT("race")) return bRacing; if (w == TEXT("fire")) return bFiring; if (w == TEXT("jet")) return bJet; if (w == TEXT("wrun")) return bRunToggle;
	return false;
}
void ASkApp::Labels()
{
	Ui.Say(TEXT("time"), FSkUi::T(TEXT("time.") + Look.Time)); Ui.Say(TEXT("season"), FSkUi::T(TEXT("season.") + Look.Season));
	Ui.Say(TEXT("weather"), FSkUi::T(Look.Weather == TEXT("vodno") ? Sk::Str(Sk::Obj(Sk::Obj(Sk::App(), TEXT("cities")), *Ui.City), TEXT("snow")) : TEXT("weather.") + Look.Weather));
	Ui.Say(TEXT("quality"), FSkUi::T(TEXT("quality.") + Quality_));
	for (const TSharedPtr<FJsonValue>& V : Sk::App()->GetArrayField(TEXT("langs"))) if (V->AsArray()[0]->AsString() == FSkUi::Lang) Ui.Say(TEXT("lang"), TEXT("🌐 ") + V->AsArray()[1]->AsString());
}
void ASkApp::Cycle(const FString& k)
{
	const TArray<FString> L = k == TEXT("time") ? TArray<FString>{ TEXT("day"), TEXT("sunset"), TEXT("night") } : k == TEXT("weather") ? TArray<FString>{ TEXT("clear"), TEXT("rain"), TEXT("snow"), TEXT("vodno") } : TArray<FString>{ TEXT("summer"), TEXT("autumn"), TEXT("winter"), TEXT("spring") };
	const FString& Now = k == TEXT("time") ? Look.Time : k == TEXT("weather") ? Look.Weather : Look.Season; const FString n = L[(L.Find(Now) + 1) % L.Num()];
	if (k == TEXT("time")) Look.SetTime(n); else if (k == TEXT("weather")) Look.SetWeather(n); else Look.SetSeason(n);
	if (k != TEXT("time")) FSkPrefs::Put(k, n);
}
static void Title(const FString& s);
void ASkApp::Pressed(const FString& w)
{
	FString p = w, q; w.Split(TEXT(":"), &p, &q);
	auto Flip = [](bool& b, const TCHAR* k) { b = !b; if (k) FSkPrefs::PutOn(k, b); };
	if (p == TEXT("city") && q.IsEmpty()) Ui.Toggle(TEXT("city"));
	else if (p == TEXT("city")) { Ui.Close(); if (Mode == TEXT("country")) CloseCountry(); if (!Map || q != Map->Id) Open(q); }
	else if (p == TEXT("places") || p == TEXT("tools") || p == TEXT("devs") || (p == TEXT("lang") && q.IsEmpty())) Ui.Toggle(p);
	else if (p == TEXT("menu")) Ui.Menu = q;
	else if (p == TEXT("lang")) { FSkUi::Lang = q; FSkPrefs::Put(TEXT("lang"), q); Ui.Close(); Huds(); }
	else if (p == TEXT("view")) { Ui.Close(); if (bReady) if (const FJ V = Sk::Obj(Sk::Obj(Map->Bake->Index, TEXT("views")), *q)) Orbit.Go(FSkOrbit::FromJson(V)); }
	else if (p == TEXT("country")) OpenCountry(); else if (p == TEXT("country-close")) CloseCountry();
	else if (p == TEXT("f15")) { Ui.Close(); if (!bReady) return; Leave(); bRacing = bFiring = false; bJet = true; StartFlight(); }
	else if (p == TEXT("help") || p == TEXT("help-close")) Ui.bHelp = !Ui.bHelp;
	else if (p == TEXT("fly")) StartFlight(); else if (p == TEXT("walk")) StartWalk(); else if (p == TEXT("bus")) StartDrive();
	else if (p == TEXT("time") || p == TEXT("weather") || p == TEXT("season")) Cycle(p);
	else if (p == TEXT("race") || p == TEXT("fire") || p == TEXT("jet")) Game(p);
	else if (p == TEXT("eject")) EjectPilot();
	else if (p == TEXT("exit")) { if (Mode == TEXT("drive")) StopDrive(); else StopFlight(); }
	else if (p == TEXT("exit2")) StopWalk();
	else if (p == TEXT("again")) StartRace(); else if (p == TEXT("free")) { bRacing = false; Ui.bResult = false; Games(); }
	else if (p == TEXT("act")) WalkAction(); else if (p == TEXT("wview")) Walk->SetView(!Walk->bFirst); else if (p == TEXT("wchar")) Walk->Swap(); else if (p == TEXT("wrun")) bRunToggle = !bRunToggle;
	else if (p == TEXT("north")) North();
	else if (p == TEXT("live")) { Flip(bLive, nullptr); if (Life) Life->bLive = bLive; }
	else if (p == TEXT("names")) Flip(bNames, TEXT("names")); else if (p == TEXT("sound")) Flip(Sound.bOn, TEXT("sound"));
	else if (p == TEXT("fps")) { Flip(bFps, nullptr); if (!bFps) Title(TEXT("091")); }
	else if (p == TEXT("ink")) { Flip(bInk, nullptr); Look.bInk = bInk; Look.Apply(); }
	else if (p == TEXT("smooth")) { Flip(bSmooth, TEXT("smooth")); Quality(); }
	else if (p == TEXT("stream")) { FSkPrefs::PutOn(TEXT("stream"), !FSkPrefs::On(TEXT("stream"))); Quality(); }
	else if (p == TEXT("traffic")) { Flip(bLess, TEXT("less")); if (Life) Life->bThin = bLess; }
	else if (p == TEXT("quality")) { Quality_ = Quality_ == TEXT("auto") ? TEXT("high") : Quality_ == TEXT("high") ? TEXT("low") : TEXT("auto"); FSkPrefs::Put(TEXT("quality"), Quality_); QLevel = 0; Quality(); }
	else if (p == TEXT("invert")) { Flip(Orbit.bInvert, TEXT("invert")); if (Walk) Walk->bInvert = Orbit.bInvert; }
	else if (p == TEXT("invertPlane")) { bool b = FSkPrefs::On(TEXT("invertPlane"), true); Flip(b, TEXT("invertPlane")); if (Flight) Flight->bInvert = b; }
	else if (p == TEXT("me") || p == TEXT("dev")) { Ui.Close(); FPlatformProcess::LaunchURL(*FString::Printf(TEXT("https://www.linkedin.com/in/%s/"), FSkUi::Devs()[p == TEXT("me") ? FSkUi::Dev(Ui.City) : FCString::Atoi(*q)].Profile), nullptr, nullptr); }
	else if (p == TEXT("shot")) { const FString F = FString(FPlatformProcess::UserDir()) / TEXT("../Pictures") / FString::Printf(TEXT("091-%s-%lld.png"), *Ui.City, FDateTime::UtcNow().ToUnixTimestamp()); FString A = F; FPaths::CollapseRelativeDirectories(A); FScreenshotRequest::RequestScreenshot(A, false, false); Ui.Say(TEXT("shot"), TEXT("✓ ") + FPaths::GetCleanFilename(A)); ShotT = 2; }
	else if (p == TEXT("share") && bReady)
	{
		const FVector2D l = FSkCountry::LonLat(Map->Id, Orbit.V.T.X, Orbit.V.T.Z);
		FPlatformApplicationMisc::ClipboardCopy(*FString::Printf(TEXT("https://bbojan.github.io/091-skopje/%s#@%.5f,%.5f,%d,%d°,%d°"), Map->Id == TEXT("skopje") ? TEXT("") : *(TEXT("?city=") + Map->Id), l.Y, l.X, (int32)Orbit.V.D, FMath::RoundToInt32(FMath::RadiansToDegrees(Orbit.V.Polar)), FMath::RoundToInt32(FMath::RadiansToDegrees(Orbit.V.Az))));
		Ui.Say(TEXT("share"), FSkUi::T(TEXT("share.copied"))); ShareT = 1.6;
	}
	Labels();
}
static void Title(const FString& s) { if (GEngine && GEngine->GameViewport) if (const TSharedPtr<SWindow> w = GEngine->GameViewport->GetWindow()) w->SetTitle(FText::FromString(s)); }
static void Cv(const TCHAR* n, float v) { if (IConsoleVariable* c = IConsoleManager::Get().FindConsoleVariable(n)) c->Set(v, ECVF_SetByConsole); }
void ASkApp::Quality()
{
	const bool bLow = Quality_ == TEXT("low") || (Quality_ == TEXT("auto") && QLevel >= 3);
	Cv(TEXT("r.AntiAliasingMethod"), !bSmooth ? 0 : bLow ? 1 : 2);
	Cv(TEXT("r.ScreenPercentage"), Quality_ == TEXT("low") ? QShare[2] : Quality_ == TEXT("auto") ? QShare[QLevel] : 100);
	Cv(TEXT("r.Shadow.MaxCSMResolution"), bLow ? 1024 : QLevel > 0 ? 2048 : 4096);
	Look.bLow = bLow; Look.Apply();
	if (Map) Map->Detail = bLow || FSkPrefs::On(TEXT("stream")) ? 0.55 : QLevel > 1 ? 0.8 : 1;
}
void ASkApp::Govern(double Dt) // slow for a while → fewer pixels; fast for long → more again
{
	if (Quality_ != TEXT("auto") || !Shot.IsEmpty() || !Map->Settled()) return;
	SlowT = Dt > 1 / 42.0 ? SlowT + Dt : FMath::Max(0.0, SlowT - Dt * 2); FastT = Dt < 1 / 57.0 ? FastT + Dt : 0;
	if (SlowT > 1.5 && QLevel < 3) { QLevel++; SlowT = 0; FastT = -20; Quality(); }
	else if (FastT > 20 && QLevel > 0) { QLevel--; FastT = 0; Quality(); }
}
void ASkApp::North()
{
	if (Mode == TEXT("map")) { FSkView v = Orbit.V; v.Az = 0; Orbit.Go(v); }
	else if (Mode == TEXT("walk")) Walk->bNorth = true; else if (Mode == TEXT("drive")) Drive->bNorth = true;
}

// ---------------------------------------------------------------- input
bool ASkApp::Down(const FKey& K) const { const APlayerController* P = PC(); return P && P->IsInputKeyDown(K); }
bool ASkApp::Hit(const FKey& K) const { const APlayerController* P = PC(); return P && P->WasInputKeyJustPressed(K); }
void ASkApp::Grab(bool b) // the mouse looks around while walking
{
	APlayerController* P = PC(); if (!P || bGrab == b) return;
	bGrab = b; P->SetShowMouseCursor(!b);
	if (b) P->SetInputMode(FInputModeGameOnly()); else { FInputModeGameAndUI M; M.SetHideCursorDuringCapture(false); P->SetInputMode(M); }
}
void ASkApp::Keys()
{
	if (Hit(EKeys::Escape))
	{
		if (Ui.bHelp) Ui.bHelp = false; else if (!Ui.Menu.IsEmpty()) Ui.Close();
		else if (Mode == TEXT("walk")) { if (bGrab) Grab(false); else StopWalk(); }
		else if (Mode == TEXT("drive")) StopDrive(); else if (Mode == TEXT("fly") || Mode == TEXT("eject")) StopFlight(); else if (Mode == TEXT("country")) CloseCountry();
		return;
	}
	if (Mode == TEXT("walk")) { if (Hit(EKeys::E)) WalkAction(); else if (Hit(EKeys::V)) Walk->SetView(!Walk->bFirst); else if (Hit(EKeys::C)) Walk->Swap(); }
	else if (Mode == TEXT("fly"))
	{
		const int32 v = Flight->bInvert ? -1 : 1;
		if (Hit(EKeys::Q)) Flight->Stunt(false, -1); if (Hit(EKeys::E)) Flight->Stunt(false, 1); if (Hit(EKeys::F)) Flight->Stunt(true, v); if (Hit(EKeys::R)) Flight->Stunt(true, -v); if (Hit(EKeys::X)) EjectPilot();
	}
}
ASkApp::FPad ASkApp::ReadPad() const
{
	FPad p; const APlayerController* P = PC(); if (!P) return p;
	auto Ax = [&](const FKey& k) { const double v = P->GetInputAnalogKeyState(k); return FMath::Abs(v) < 0.15 ? 0 : (v - FMath::Sign(v) * 0.15) / 0.85; };
	p.lx = FMath::Clamp(Ax(EKeys::Gamepad_LeftX) + Down(EKeys::Gamepad_DPad_Right) - Down(EKeys::Gamepad_DPad_Left), -1.0, 1.0); p.ly = FMath::Clamp(-Ax(EKeys::Gamepad_LeftY) + Down(EKeys::Gamepad_DPad_Down) - Down(EKeys::Gamepad_DPad_Up), -1.0, 1.0);
	p.rx = Ax(EKeys::Gamepad_RightX); p.ry = -Ax(EKeys::Gamepad_RightY); p.lt = P->GetInputAnalogKeyState(EKeys::Gamepad_LeftTriggerAxis); p.rt = P->GetInputAnalogKeyState(EKeys::Gamepad_RightTriggerAxis);
	p.lb = Down(EKeys::Gamepad_LeftShoulder); p.rb = Down(EKeys::Gamepad_RightShoulder); p.a = Down(EKeys::Gamepad_FaceButton_Bottom); p.b = Down(EKeys::Gamepad_FaceButton_Right); p.x = Down(EKeys::Gamepad_FaceButton_Left); p.y = Down(EKeys::Gamepad_FaceButton_Top); p.start = Down(EKeys::Gamepad_Special_Right);
	p.bFlick = FMath::Abs(p.rx) > 0.7 || FMath::Abs(p.ry) > 0.7;
	return p;
}
void ASkApp::MapInput(double Dt, double x, double y)
{
	APlayerController* P = PC(); if (!P) return;
	FVector2D M = Mouse; P->GetMousePosition(M.X, M.Y); const FVector2D d = M - Mouse; Mouse = M;
	const bool L = Down(EKeys::LeftMouseButton), R = Down(EKeys::RightMouseButton) || Down(EKeys::MiddleMouseButton), bMod = Down(EKeys::LeftControl) || Down(EKeys::LeftShift);
	if ((L || R) && !bHeldMouse) { Ui.Close(); Ui.bHelp = false; }
	if ((L || R) && bHeldMouse && !d.IsZero()) { if (R || bMod) Orbit.Turn(d.X, d.Y); else Orbit.Pan(d.X, d.Y, Viewport().Y); }
	bHeldMouse = L || R;
	const double Wh = P->GetInputAnalogKeyState(EKeys::MouseWheelAxis);
	if (Wh != 0) { FVector g; Orbit.Zoom(FMath::Pow(0.9, FMath::Clamp(Wh, -4.0, 4.0)), GroundAt(M, Orbit.V.T.Y, g) ? &g : nullptr); }
	if (Down(EKeys::LeftCommand) || Down(EKeys::RightCommand)) return;
	auto K = [&](const FKey& a) { return Down(a) ? 1.0 : 0.0; };
	const double Inv = Orbit.bInvert ? -1 : 1, Rt = K(EKeys::E) - K(EKeys::Q) + Pad.rx, Tl = (K(EKeys::R) - K(EKeys::F)) * Inv - Pad.ry * Inv, Zm = FMath::Clamp(K(EKeys::Hyphen) + K(EKeys::Subtract) + K(EKeys::Z) - K(EKeys::Equals) - K(EKeys::Add) - K(EKeys::X), -1.0, 1.0) + Pad.lt - Pad.rt, Up = FMath::Clamp(K(EKeys::C) - K(EKeys::V) + Pad.lb - Pad.rb, -1.0, 1.0);
	if (!(x || y || Rt || Tl || Zm || Up)) return;
	FSkView& v = Orbit.V; Orbit.bGoing = false; const FVector f(-FMath::Sin(v.Az), 0, -FMath::Cos(v.Az));
	v.T += (f * y + FVector(-f.Z, 0, f.X) * x) * v.D * 0.6 * Dt; v.Az = Wrap(v.Az - Rt * 1.6 * Dt); v.Polar = FMath::Clamp(v.Polar + Tl * 1.1 * Dt, 0.12, 1.48); v.D = FMath::Clamp(v.D * FMath::Exp(Zm * 1.4 * Dt), 60.0, 26000.0);
	if (Up) { FVector a = FSkOrbit::Arm(v.Polar, v.Az) * v.D; a.Y = FMath::Max(1.0, a.Y + Up * 0.6 * Dt * v.D); v.D = FMath::Clamp(a.Size(), 60.0, 26000.0); v.Polar = FMath::Clamp(FMath::Acos(a.Y / a.Size()), 0.12, 1.48); }
	Orbit.Clamp();
}
void ASkApp::CountryInput(double Dt)
{
	APlayerController* P = PC(); if (!P) return;
	FVector2D M = Mouse; P->GetMousePosition(M.X, M.Y); const FVector2D d = M - Mouse; Mouse = M;
	const bool L = Down(EKeys::LeftMouseButton), R = Down(EKeys::RightMouseButton) || Down(EKeys::MiddleMouseButton); FSkCountryView& c = Country;
	auto At = [&] { const int32 t = Ui.TagAt(M / Viewport()); return t >= 0 ? t : c.ZoneAt(M); };
	if ((L || R) && !bHeldMouse) { PressAt = M; Ui.Close(); Ui.bHelp = false; }
	if (R && bHeldMouse) { c.Az -= d.X * 0.005; c.Polar = FMath::Clamp(c.Polar - d.Y * 0.004, 0.02, 1.05); }
	else if (L && bHeldMouse) { const double k = 2 * c.D * TanV / Viewport().Y; c.Target += FVector(FMath::Cos(c.Az), 0, -FMath::Sin(c.Az)) * -d.X * k + FVector(FMath::Sin(c.Az), 0, FMath::Cos(c.Az)) * -d.Y * k; }
	else if (!L && !R)
	{
		if (Shot.IsEmpty()) c.SetHover(At());
		if (bHeldMouse && FVector2D::Distance(PressAt, M) < 5) { const int32 z = At(); if (z >= 0 && FSkCountry::Baked(FSkCountry::Zones()[z].City)) { bHeldMouse = false; Pressed(TEXT("city:") + FSkCountry::Zones()[z].City); return; } }
	}
	bHeldMouse = L || R;
	if (const double Wh = P->GetInputAnalogKeyState(EKeys::MouseWheelAxis)) c.D *= FMath::Pow(0.92, FMath::Clamp(Wh, -4.0, 4.0));
	auto K = [&](const FKey& a, const FKey& b) { return Down(a) || Down(b) ? 1.0 : 0.0; };
	const double x = K(EKeys::D, EKeys::Right) - K(EKeys::A, EKeys::Left) + Pad.lx, y = K(EKeys::W, EKeys::Up) - K(EKeys::S, EKeys::Down) - Pad.ly; const FVector f(-FMath::Sin(c.Az), 0, -FMath::Cos(c.Az));
	c.Target += (f * y + FVector(-f.Z, 0, f.X) * x) * c.D * 0.6 * Dt; c.D *= FMath::Exp((K(EKeys::Hyphen, EKeys::Subtract) - K(EKeys::Equals, EKeys::Add) + Pad.lt - Pad.rt) * 1.4 * Dt);
}
void ASkApp::Steer(double Dt)
{
	Was = Pad; Pad = ReadPad(); const FPad& p = Pad;
	if (!Pending.IsEmpty() || !bReady) return;
	Keys();
	auto K = [&](const FKey& a, const FKey& b) { return Down(a) || Down(b) ? 1.0 : 0.0; }; auto H = [&](const TCHAR* k) { return Ui.Held.Contains(k) || Hold.Contains(k) ? 1.0 : 0.0; };
	const double yk = K(EKeys::W, EKeys::Up) - K(EKeys::S, EKeys::Down) + H(TEXT("up")) - H(TEXT("down")), x = K(EKeys::D, EKeys::Right) - K(EKeys::A, EKeys::Left) + H(TEXT("right")) - H(TEXT("left")) + p.lx, y = yk - p.ly;
	const bool bB = p.b && !Was.b, bA = p.a && !Was.a, bX = p.x && !Was.x, bY = p.y && !Was.y, bS = p.start && !Was.start;
	if (Mode == TEXT("fly"))
	{
		const bool sp = Down(EKeys::SpaceBar); FSkInput& i = Flight->In;
		i.Turn = x; i.Climb = y; i.bBoost = Down(EKeys::LeftShift) || Down(EKeys::RightShift) || (sp && !bFiring && !bJet) || H(TEXT("boost")) || p.a || p.rt > 0.3;
		i.bSlow = Down(EKeys::LeftControl) || Down(EKeys::RightControl) || H(TEXT("slow")) || (!bFiring && p.lt > 0.3); i.bDrop = (sp && bFiring) || H(TEXT("drop")) || (bFiring && p.lt > 0.3); i.bShoot = (sp && bJet) || H(TEXT("shoot")) || (bJet && p.x);
		if (bAuto) Auto();
		if (p.bFlick && !Was.bFlick) { if (FMath::Abs(p.rx) >= FMath::Abs(p.ry)) Flight->Stunt(false, p.rx > 0 ? 1 : -1); else Flight->Stunt(true, p.ry > 0 ? 1 : -1); }
		if (bB) StopFlight(); else if (bX && !bJet) Game(TEXT("race")); else if (bY && bJet) EjectPilot(); else if (bY) Game(TEXT("fire")); else if (bS && bRacing) StartRace(); else if (bS && !bFiring) Game(TEXT("jet"));
	}
	else if (Mode == TEXT("eject")) { Flight->In.Turn = x; Flight->In.Climb = y; if (bB) StopFlight(); }
	else if (Mode == TEXT("drive")) { Drive->Steer = x; Drive->Throttle = yk + (FMath::Abs(p.rt - p.lt) > 0.05 ? p.rt - p.lt : -p.ly); if (bB) StopDrive(); }
	else if (Mode == TEXT("walk"))
	{
		APlayerController* P = PC(); Walk->Move = FVector2D(x, y); Walk->bRun = bRunToggle || Down(EKeys::LeftShift) || Down(EKeys::RightShift) || p.x; Walk->Look += FVector2D(p.rx * 900, p.ry * 650) * Dt;
		if (Hit(EKeys::LeftMouseButton) && Shot.IsEmpty()) Grab(true);
		if (P && bGrab) { float dx = 0, dy = 0; P->GetInputMouseDelta(dx, dy); Walk->Look += FVector2D(dx, -dy) * 14; }
		if (bA) WalkAction(); else if (bB) StopWalk(); else if (bY) Walk->SetView(!Walk->bFirst); else if (bS) Walk->Swap();
	}
	else if (Mode == TEXT("map")) { MapInput(Dt, x, y); if (bY) StartFlight(); }
	else CountryInput(Dt);
}

// ---------------------------------------------------------------- the frame
void ASkApp::Tick(float DeltaTime)
{
	Super::Tick(DeltaTime);
	const double Dt = FMath::Min(DeltaTime, 0.25f); Frame++;
	Look.Tick(Dt); Ui.Tick(Dt);
	if (bFps && (FpsN++, FpsT += DeltaTime) > 0.5) { Title(FString::Printf(TEXT("091 · %d fps · %s"), FMath::RoundToInt32(FpsN / FpsT), Quality_ == TEXT("low") ? TEXT("65%") : *FString::Printf(TEXT("%d%%"), Quality_ == TEXT("auto") ? FMath::RoundToInt32(QShare[QLevel]) : 100))); FpsN = 0; FpsT = 0; }
	if (!SoundFile.IsEmpty() && Sound.Ready()) { SoundTest(); return; }
	if (ShareT > 0 && (ShareT -= Dt) <= 0) Ui.Say(TEXT("share"), FString()); if (ShotT > 0 && (ShotT -= Dt) <= 0) Ui.Say(TEXT("shot"), FString());
	if (!Pending.IsEmpty()) { if (--PendingIn <= 0) Load(); return; }
	if (LoadT > 0 && Map && Map->bComplete) { UE_LOG(LogSk, Display, TEXT("LOAD %s whole map %.2f s"), *Map->Id, FPlatformTime::Seconds() - LoadT); LoadT = 0; }
	if (Map) Ui.Loading(bReady && (Map->bComplete || Mode != TEXT("map")) ? 1 : FMath::Max(0.05, Map->Progress()));
	if (!bReady) return;
	if (Do.Num()) { TestT += Dt; for (int32 i = Do.Num() - 1; i >= 0; i--) if (TestT > Do[i].Key) { const FString w = Do[i].Value; Do.RemoveAt(i); if (Hand(w)) continue; if (w == TEXT("roll")) Flight->Stunt(false, 1); else if (w == TEXT("loop")) Flight->Stunt(true, 1); else if (w == TEXT("hover")) Country.SetHover(3); else if (w.StartsWith(TEXT("menu-"))) Ui.Menu = w.Mid(5); else Pressed(w.Replace(TEXT("-"), TEXT(":"))); if (!bReady) return; } }
	Steer(Dt);
	if (!bReady) return;
	Look.SetW(15, FMath::Max(1.0, Viewport().Y / 1000.0));
	if (Mode == TEXT("country"))
	{
		Country.Update(); Look.Fit(9000); const FVector2D h = FVector2D(1.2, 4) * Country.D; if (!h.Equals(Look.HazeRange, 1)) { Look.HazeRange = h; Look.Apply(); } Look.ShadowTo(Country.D * 3);
		Look.Set(18, Eye, 0); Ui.bLabels = false; Shoot(Dt); return;
	}
	FVector At = Orbit.V.T; double Dist = Orbit.V.D; const bool bMap = Mode == TEXT("map");
	if (bMap) { Orbit.Tick(Dt); Place(Orbit.Eye(), Orbit.V.T, FVector(0, 1, 0), Orbit.Fov); At = Orbit.V.T; Dist = Orbit.V.D; Look.Fit(Dist); }
	else if (Mode == TEXT("fly")) { Fly(Dt); At = Flight->Pos; Dist = FVector::Dist(Eye, At); Look.Fit(Flight->bJet ? 1050 : 480); }
	else if (Mode == TEXT("eject")) { EjectFrame(Dt); At = Mode == TEXT("walk") ? Walk->Pos : Eject.Pos; Dist = 30; Look.Fit(220); }
	else if (Mode == TEXT("drive")) { Drive->Update(Dt); At = Drive->Pos; Dist = 45; Look.Fit(220); Ui.Say(TEXT("stats"), FString::Printf(TEXT("%d %s"), Drive->Kmh(), *FSkUi::T(TEXT("u.kmh")))); }
	else { WalkFrame(Dt); At = Walk->Pos; Dist = 8; Look.ShadowTo(260); }
	const bool bWalk = Mode == TEXT("walk"), bDrive = Mode == TEXT("drive");
	Look.Set(5, FVector(Look.Clock, bWalk ? 7.5 : bDrive ? 13 : 0, 1.12 * Look.Wx.Sat), 0.3 + 0.6 * Look.Wx.Haze); Look.Set(18, Eye, 0);
	Map->bNearTrees = bWalk || bDrive; Map->Update(Eye); for (auto& e : Hop.Near) e.Value->Update(e.Value->At.Inverse() * Eye);
	Life->Update(Dt, Dist, Eye, At, bMap);
	Ui.bLabels = bNames && (Mode == TEXT("map") || bWalk); Ui.LabelDist = Dist; Ui.Heading = -FMath::Atan2(CF.X, -CF.Z);
	Sounds(Dt, Dist); Govern(DeltaTime); Shoot(Dt);
}
static FString Far(double d) { return d > 1000 ? FString::Printf(TEXT("%.1f %s"), d / 1000, *FSkUi::T(TEXT("u.km"))) : FString::Printf(TEXT("%d %s"), FMath::RoundToInt32(d), *FSkUi::T(TEXT("u.m"))); }
void ASkApp::Fly(double Dt)
{
	Flight->Update(Dt);
	if (Hop.bOn) Hop.Update(Dt, Flight->Pos, Flight->Yaw);
	const FVector p = Flight->Pos; auto T = [](const FString& k) { return FSkUi::T(k); };
	Ui.Say(TEXT("stats"), FString::Printf(TEXT("%d %s · %d %s"), Flight->Kmh(), *T(TEXT("u.kmh")), FMath::RoundToInt32(Flight->Agl()), *T(TEXT("u.m"))));
	FString Warn = Flight->Warn.IsEmpty() ? FString() : T(TEXT("warn.") + Flight->Warn);
	if (bFiring && Fire)
	{
		Fire->Update(Dt, p, Flight->Fwd() * Flight->Speed, Flight->Yaw, Flight->bDropping, Flight->StuntKind != 0); Flight->FloorWant = Fire->bOverWater ? 5 : 38;
		Ui.Say(TEXT("game"), FString::Printf(TEXT("🔥 %d · ★ %d · 💧 %d%%"), Fire->Out, Fire->Best, FMath::RoundToInt32(Fire->Water.Tank * 100)));
		Ui.Say(TEXT("flash"), Fire->Flash.IsEmpty() ? FString() : T(Fire->Flash == TEXT("out") ? FString(TEXT("fire.out")) : TEXT("fire.new.") + Fire->Flash));
		const FSkFire::FSlot* N = nullptr; double nd = 1e9;
		for (const FSkFire::FSlot& s : Fire->Slots) if (s.State == 1) { const double d = FVector2D(s.p.X - p.X, s.p.Z - p.Z).Size(); if (d < nd) { nd = d; N = &s; } }
		Ui.bNav = N != nullptr;
		const bool bClose = N && nd < 480 && (FVector2D(N->p.X - p.X, N->p.Z - p.Z) | FVector2D(FMath::Sin(Flight->Yaw), -FMath::Cos(Flight->Yaw))) > -60;
		Flight->bAim = bClose; Flight->bFalling = Fire->Water.Falling(); Flight->AimY = bClose ? N->Top : Fire->Water.Aim.Y;
		if (N) { Ui.NavA = FMath::Atan2(N->p.X - p.X, -(N->p.Z - p.Z)) - Flight->Yaw; Ui.Say(TEXT("dist"), FString::Printf(TEXT("🔥 %s · %s"), *T(FString(TEXT("fire.kind.")) + FSkFire::KindName(N->Kind)), *Far(nd))); }
		if (Fire->bScooping) Warn = T(TEXT("fire.scoop")); else if (Flight->Warn == TEXT("low") && Fire->bOverWater) Warn.Empty(); else if (Warn.IsEmpty() && Fire->Water.Tank <= 0) Warn = T(Sk::Str(Spec(), TEXT("refill")));
		const int32 n = Fire->Burning(); if (Fire->Out > Heard.Out) Sound.Play(TEXT("out")); else if (n > Heard.Fires) Sound.Play(TEXT("alarm"));
		Heard.Out = Fire->Out; Heard.Fires = n; Heard.Near = FMath::Clamp(1 - nd / 520, 0.0, 1.0);
	}
	else if (bRacing && Race)
	{
		Race->Update(Dt, p); const int32 n = Race->Next; const FString Tm = FSkRace::Fmt(Race->Time);
		if (Race->bFinished && !Heard.bEnd) { Sound.Play(TEXT("finish")); Heard.bEnd = true; Ui.bResult = true; Ui.Say(TEXT("result"), FString::Printf(TEXT("%s %s\n%s %d/%d\n%s"), *T(TEXT("r.time")), *Tm, *T(TEXT("r.balloons")), Race->Popped, Race->Balloons.Num(), *(Race->bNewBest ? T(TEXT("newBest")) : FSkUi::T(TEXT("best"), TEXT("t"), FSkRace::Fmt(Race->Best))))); }
		else if (n > Heard.Ring) Sound.Play(TEXT("ding"));
		if (Race->Popped > Heard.Pop) Sound.Play(TEXT("pop"));
		Heard.Ring = n; Heard.Pop = Race->Popped; if (!Race->bFinished) Heard.bEnd = false;
		Ui.Say(TEXT("game"), FString::Printf(TEXT("◎ %d/%d · ⏱ %s · 🎈 %d/%d"), n, Race->Rings.Num(), *Tm, Race->Popped, Race->Balloons.Num())); Ui.Say(TEXT("flash"), Race->Flash);
		Ui.bNav = !Race->bFinished && Race->Rings.IsValidIndex(n);
		if (Ui.bNav) { const FSkRace::FRing& r = Race->Rings[n]; Ui.NavA = FMath::Atan2(r.p.X - p.X, -(r.p.Z - p.Z)) - Flight->Yaw; Ui.Say(TEXT("dist"), (r.bFinal ? T(TEXT("finish")) + TEXT(": ") : FString()) + r.Name + TEXT(" · ") + Far(FVector2D(r.p.X - p.X, r.p.Z - p.Z).Size())); }
	}
	else { Ui.bNav = false; Ui.Say(TEXT("game"), FString()); Ui.Say(TEXT("flash"), FString()); }
	Ui.Say(TEXT("warn"), Warn);
	if (Flight->bJet)
	{
		FString s; if (!Hop.Next.IsEmpty()) { s = TEXT("→ ") + Sk::Str(Sk::Obj(Sk::Obj(Sk::App(), TEXT("cities")), *Hop.Next), TEXT("name")) + TEXT(" "); const int32 k = Hop.Progress(Hop.Next) * 4; if (Hop.State(Hop.Next) == TEXT("ready")) s += TEXT("✓"); else for (int32 i = 0; i < 4; i++) s += i < k ? TEXT("▓") : TEXT("░"); }
		Ui.Say(TEXT("next"), s); Heat();
		if (Flight->bSonicNew) { Sound.Play(TEXT("sonic")); Flight->bSonicNew = false; } if (Flight->bKickNew) { Sound.Play(TEXT("kick")); Flight->bKickNew = false; }
		const bool bHigh = Flight->Agl() > 600;
		for (int32 i = 0; i < 2; i++) { const FVector t = Flight->On(FVector(i ? 8.2 : -8.2, 0.15, 5.8)); if (bHigh && bTips) Rockets.Contrail(i, Tips[i], t); Tips[i] = t; }
		bTips = bHigh;
	}
	else Ui.Say(TEXT("next"), FString());
	DoRockets(Dt, Flight->bShooting);
}
void ASkApp::DoRockets(double Dt, bool b)
{
	if (!b && !Rockets.Busy()) return;
	Rockets.Update(Dt, b, Flight->Pos, Flight->Fwd(), Flight->Right(), Flight->Speed);
	if (Rockets.bLaunched) Sound.Play(TEXT("launch"));
	for (const FVector& q : Rockets.Booms) Sound.Play(TEXT("boom"), FMath::Clamp(1 - FVector::Dist(Eye, q) / 6000, 0.15, 1.0));
}
void ASkApp::Heat() // the shimmer behind the nozzles
{
	const double v = Flight->Kmh(); auto L = [v](double a, double b, double c) { return v <= 1325 ? FMath::Lerp(a, b, FMath::Clamp((v - 662) / 663, 0.0, 1.0)) : FMath::Lerp(b, c, FMath::Clamp((v - 1325) / 1325, 0.0, 1.0)); };
	const FVector a = Flight->On(FVector(0, 0.15, 12.6)), b = Flight->On(FVector(0, 0.15, 12.6 + L(12, 22, 85))); FVector2D fa, fb;
	if (!Project(a, fa) || !Project(b, fb)) { Look.Set(19, FVector(0), 0); return; }
	Look.Set(19, FVector(L(0.3, 0.6, 1.5) * (1 + 1.6 * Flight->Sonic()), 0, 0), 0); Look.Set(56, FVector(fa.X, fa.Y, fb.X), fb.Y); Look.Set(57, FVector(L(1.8, 2.4, 4.4) / (FVector::Dist(Eye, a) * 2 * TanV), 0, 0), 0);
}
void ASkApp::EjectFrame(double Dt)
{
	Hop.Ground.Update(Eject.Pos.X, Eject.Pos.Z);
	const bool bLanded = Eject.Update(Dt, Flight->In.Turn, Flight->In.Climb);
	if (bCrash)
	{
		CrashV.Y -= 9.8 * Dt; CrashV *= FMath::Exp(-Dt * 0.15); CrashSpin += Dt * 1.6; CrashP += CrashV * Dt;
		SkKit::Put(Flight->Plane, FSkB::Arc(FVector(0, 0, -1), CrashV.GetSafeNormal()) * FSkB::Roll(CrashSpin), CrashP);
		const double g = Ground(CrashP.X, CrashP.Z);
		if (CrashP.Y <= g + 2) { Rockets.Blast(FVector(CrashP.X, g, CrashP.Z)); SkKit::Vis(Flight->Plane, false); bCrash = false; Sound.Play(TEXT("boom")); }
	}
	DoRockets(Dt, false); Ui.Say(TEXT("stats"), FString::Printf(TEXT("🪂 %d %s"), FMath::RoundToInt32(Eject.Agl()), *FSkUi::T(TEXT("u.m"))));
	if (bLanded) { const FVector p(FMath::Clamp(Eject.Pos.X, -Map->hw + 40, Map->hw - 40), 0, FMath::Clamp(Eject.Pos.Z, -Map->hh + 40, Map->hh - 40)); StopFlight(false); StartWalk(&p); }
}
void ASkApp::WalkFrame(double Dt)
{
	Walk->Update(Dt); auto T = [](const FString& k) { return FSkUi::T(k); };
	const FString a = Walk->Action(); Ui.Say(TEXT("act"), a.IsEmpty() ? FString() : TEXT("E — ") + T(TEXT("act.") + a));
	Ui.Say(TEXT("who"), T(Walk->Label())); Ui.Say(TEXT("wview"), Walk->bFirst ? TEXT("🎥") : TEXT("👁"));
	FString Who = TEXT("🐕"); if (Walk->bDog) T(TEXT("char.") + Walk->Walker).Split(TEXT(" "), &Who, nullptr); Ui.Say(TEXT("wchar"), Who);
	const FSkBusAt b = HasBuses() && a != TEXT("bus") ? Life->NearestBus(Walk->Pos.X, Walk->Pos.Z, 2500) : FSkBusAt(); Ui.bBus = b.bIs;
	Ui.Say(TEXT("busdist"), b.bIs ? TEXT("🚌 ") + Far(b.D) : FString()); if (b.bIs) Ui.BusA = FMath::Atan2(b.x - Walk->Pos.X, -(b.z - Walk->Pos.Z)) - Walk->CamYaw;
	FString k, n; Ui.bInfo = Walk->Info(k, n); if (Ui.bInfo) { Ui.Say(TEXT("iname"), n); Ui.Say(TEXT("itext"), T(TEXT("info.") + k)); }
	Ui.Say(TEXT("wflash"), Walk->Bark > 0 ? T(TEXT("bark")) : FString());
}
void ASkApp::Sounds(double Dt, double Dist)
{
	const bool f = Mode == TEXT("fly"); const double v = Flight->Kmh(); FSkHeard s;
	s.Mode = Mode == TEXT("eject") ? TEXT("walk") : Mode; s.Speed = f && bJet ? FMath::Clamp((v - 662) / 1988, 0.0, 1.0) : f ? FMath::Clamp((v - 198) / 306, 0.0, 1.0) : Mode == TEXT("drive") ? FMath::Min(1.0, Drive->Kmh() / 70.0) : 0;
	s.bTractor = f && bFiring; s.bJet = f && bJet; s.Burner = s.bJet ? Flight->Burner() : 0; s.bDropping = s.bTractor && Flight->bDropping && Fire && Fire->Water.Tank > 0; s.bScooping = s.bTractor && Fire && Fire->bScooping; s.Fire = s.bTractor ? Heard.Near : 0;
	s.Rain = Look.Wx.Rain; s.Night = Look.Now.Night; s.Near = Mode == TEXT("walk") ? 1 : FMath::Clamp(1 - (Dist - 300) / 5000, 0.0, 1.0);
	Sound.Update(Dt, s);
}

// ---------------------------------------------------------------- test runs
void ASkApp::TestMode()
{
	bRacing = Test == TEXT("race"); bFiring = Test == TEXT("fire"); bJet = Test == TEXT("jet"); const double y = FMath::DegreesToRadians(TestYaw);
	if (bRacing || bFiring || bJet || Test == TEXT("fly")) StartFlight(nullptr, TestYaw < 1e8 ? &y : nullptr);
	else if (Test == TEXT("walk")) StartWalk(); else if (Test == TEXT("bus")) StartDrive(); else if (Test == TEXT("country")) OpenCountry(); else if (Test == TEXT("help")) Ui.bHelp = true; else Ui.Menu = Test;
}
void ASkApp::Auto() // plays a game by itself
{
	if (bRacing && Race && !Race->bFinished && Frame % 20 == 0) Flight->Pos = Race->Rings[Race->Next].p;
	if (bFiring && Fire) for (const FSkFire::FSlot& s : Fire->Slots) if (s.State == 1)
	{
		if (Fire->Water.Tank <= 0.02) Fire->Water.Tank = 1;
		if (Frame % 240 == 0) Flight->Pos = FVector(s.p.X, s.Top + 60, s.p.Z) - Flat(Flight->Yaw) * 200;
		Flight->In.bDrop = true; break;
	}
}
/** real events through Slate, as from the hand: press_W, release_W, down_x_y, move_x_y, up_x_y (shares of the window), wheel_n */
bool ASkApp::Hand(const FString& w)
{
	TArray<FString> A; w.ParseIntoArray(A, TEXT("_")); FSlateApplication& Sl = FSlateApplication::Get();
	if (A.Num() < 2 || !GEngine->GameViewport || !GEngine->GameViewport->GetGameViewportWidget()) return false;
	const FGeometry& G = GEngine->GameViewport->GetGameViewportWidget()->GetTickSpaceGeometry(); const TSharedPtr<FGenericWindow> Nw = GEngine->GameViewport->GetWindow()->GetNativeWindow();
	auto At = [&](double x, double y) { return FVector2D(G.LocalToAbsolute(FVector2D(G.GetLocalSize()) * FVector2D(x, y))); };
	auto Ev = [&](const FVector2D& p, const FVector2D& q, bool bDown, const FKey& K, double Wh = 0) { TSet<FKey> B; if (bDown) B.Add(EKeys::LeftMouseButton); return FPointerEvent(0, p, q, B, K, Wh, FModifierKeysState()); };
	const FKey K(*A[1]); const double x = FCString::Atod(*A[1]), y = A.Num() > 2 ? FCString::Atod(*A[2]) : 0;
	if (A[0] == TEXT("press")) Sl.ProcessKeyDownEvent(FKeyEvent(K, FModifierKeysState(), 0, false, 0, 0));
	else if (A[0] == TEXT("release")) Sl.ProcessKeyUpEvent(FKeyEvent(K, FModifierKeysState(), 0, false, 0, 0));
	else if (A[0] == TEXT("move")) { const FVector2D p = At(x, y); Sl.ProcessMouseMoveEvent(Ev(p, p, bHandDown, EKeys::Invalid)); }
	else if (A[0] == TEXT("down")) { const FVector2D p = At(x, y); bHandDown = true; Sl.ProcessMouseMoveEvent(Ev(p, p, false, EKeys::Invalid)); Sl.ProcessMouseButtonDownEvent(Nw, Ev(p, p, true, EKeys::LeftMouseButton)); }
	else if (A[0] == TEXT("up")) { const FVector2D p = At(x, y); bHandDown = false; Sl.ProcessMouseButtonUpEvent(Ev(p, p, false, EKeys::LeftMouseButton)); }
	else if (A[0] == TEXT("wheel")) { const FVector2D p = At(0.5, 0.5); Sl.ProcessMouseWheelOrGestureEvent(Ev(p, p, false, EKeys::Invalid, x), nullptr); }
	else return false;
	UE_LOG(LogSk, Display, TEXT("HAND %s: mode %s, menu '%s', at %.0f %.0f, D %.0f, az %.2f"), *w, *Mode, *Ui.Menu, Orbit.V.T.X, Orbit.V.T.Z, Orbit.V.D, Orbit.V.Az);
	return true;
}
void ASkApp::SoundTest()
{
	struct FStep { const TCHAR* n; FSkHeard s; const TCHAR* Ev; }; TArray<FStep> L;
	auto Add = [&](const TCHAR* n, TFunctionRef<void(FSkHeard&)> f, const TCHAR* Ev = nullptr) { FStep e{ n, {}, Ev }; e.s.Mode = TEXT("fly"); e.s.Speed = 0.5; f(e.s); L.Add(e); };
	Add(TEXT("plane"), [](FSkHeard&) {}); Add(TEXT("tractor"), [](FSkHeard& s) { s.bTractor = true; }); Add(TEXT("water"), [](FSkHeard& s) { s.bTractor = s.bDropping = true; s.Fire = 0.8; }); Add(TEXT("jet"), [](FSkHeard& s) { s.bJet = true; s.Burner = 1; s.Speed = 1; }); Add(TEXT("bus"), [](FSkHeard& s) { s.Mode = TEXT("drive"); });
	Add(TEXT("birds"), [](FSkHeard& s) { s.Mode = TEXT("walk"); s.Near = 1; }); Add(TEXT("rain"), [](FSkHeard& s) { s.Mode = TEXT("walk"); s.Near = s.Rain = 1; }); Add(TEXT("crickets"), [](FSkHeard& s) { s.Mode = TEXT("walk"); s.Near = s.Night = 1; });
	for (const TCHAR* e : { TEXT("ding"), TEXT("pop"), TEXT("finish"), TEXT("out"), TEXT("alarm"), TEXT("launch"), TEXT("boom"), TEXT("kick"), TEXT("sonic"), TEXT("bark") }) Add(e, [](FSkHeard& s) { s.Mode = TEXT("quiet"); }, e);
	TArray<int16> W; Sound.bOn = true;
	for (const FStep& e : L)
	{
		double q = 0, pk = 0; const int32 n = FSkSound::RATE / 20; TArray<float> b; b.SetNum(n);
		if (e.Ev) Sound.Play(e.Ev);
		for (int32 i = 0; i < 40; i++) { Sound.Update(0.05, e.s); Sound.Mix(b.GetData(), n); for (const float f : b) { if (i > 9 || e.Ev) q += f * f; pk = FMath::Max(pk, (double)FMath::Abs(f)); W.Add(f * 32000); } }
		UE_LOG(LogSk, Display, TEXT("SOUND %s rms %.3f peak %.3f"), e.n, FMath::Sqrt(q / (n * 40)), pk);
	}
	const uint32 D = W.Num() * 2, R = FSkSound::RATE, H[11] = { 0x46464952, D + 36, 0x45564157, 0x20746d66, 16, 0x10001, R, R * 2, 0x100002, 0x61746164, D };
	TArray<uint8> F; F.Append((const uint8*)H, 44); F.Append((const uint8*)W.GetData(), D); FFileHelper::SaveArrayToFile(F, *SoundFile); SoundFile.Empty(); FPlatformMisc::RequestExit(false);
}
void ASkApp::Shoot(double Dt)
{
	if (Shot.IsEmpty() || !Map || (Waited == 0 && !Map->Settled() && !Hop.bOn && Mode != TEXT("country"))) return;
	const double T = FPlatformTime::Seconds();
	Waited += Dt;
	if (Waited > 1.5 && LastFrame > 0 && ShotStage == 0) Frames.Add((T - LastFrame) * 1000);
	LastFrame = T;
	if (ShotStage == 0 && Waited > After + 1.5) { FScreenshotRequest::RequestScreenshot(Shot, true, false); ShotStage = 1; Waited = 0.001; }
	else if (ShotStage == 1 && Waited > 0.6)
	{
		ShotStage = 2;
		Frames.Sort();
		UE_LOG(LogSk, Display, TEXT("MEM %.1f GB, peak %.1f"), FPlatformMemory::GetStats().UsedPhysical / 1e9, FPlatformMemory::GetStats().PeakUsedPhysical / 1e9);
		if (Frames.Num()) UE_LOG(LogSk, Display, TEXT("SHOT %s %s: %d frames, median %.1f ms, 95%% %.1f, worst %.1f, gpu %.1f ms"), *Map->Id, *Mode, Frames.Num(), Frames[Frames.Num() / 2], Frames[Frames.Num() * 95 / 100], Frames.Last(), FPlatformTime::ToMilliseconds(RHIGetGPUFrameCycles()));
		FPlatformMisc::RequestExit(false);
	}
}
