#include "SkSound.h"
#include "Async/Async.h"
#include "Components/AudioComponent.h"
#include "Engine/World.h"
#include "Kismet/GameplayStatics.h"
#include "Sound/SoundWaveProcedural.h"

using FBuf = TArray<float>;
enum { PROPS, BUS, WHINE, CRICKET, WIND, RAIN, WATER, FIRE, JETN, RUMBLE, BURN, LOOPS };
struct FSkSound::FMixer
{
	FBuf Loop[LOOPS]; TMap<FString, FBuf> Sfx; TAtomic<bool> bReady{ false }, bRun{ true };
	FCriticalSection Lock;
	struct FL { double At = 0, Vol = 0, Want = 0, Pitch = 1; } L[LOOPS];
	struct FS { const FBuf* B; int32 At; float Vol; }; TArray<FS> S;
	void Make();
	void Mix(float* o, int32 n)
	{
		FMemory::Memzero(o, n * sizeof(float));
		if (!bReady) return;
		FScopeLock _(&Lock);
		const double k = 1 - FMath::Exp(-1.0 / (0.13 * RATE));
		for (int32 q = 0; q < LOOPS; q++)
		{
			FL& l = L[q]; const FBuf& b = Loop[q]; const int32 N = b.Num();
			if (l.Vol < 5e-4 && l.Want <= 0) { l.Vol = 0; continue; }
			for (int32 i = 0; i < n; i++) { l.Vol += (l.Want - l.Vol) * k; const int32 a = (int32)l.At; const float f = l.At - a; o[i] += FMath::Lerp(b[a], b[(a + 1) % N], f) * l.Vol * 0.7; l.At += l.Pitch; while (l.At >= N) l.At -= N; }
		}
		for (int32 q = S.Num() - 1; q >= 0; q--) { FS& s = S[q]; const int32 m = FMath::Min(n, s.B->Num() - s.At); for (int32 i = 0; i < m; i++) o[i] += (*s.B)[s.At + i] * s.Vol * 0.7f; s.At += m; if (s.At >= s.B->Num()) S.RemoveAtSwap(q); }
		for (int32 i = 0; i < n; i++) o[i] = FMath::Tanh(o[i]); // never clips
	}
};
static float Nz() { return FMath::FRand() * 2 - 1; }
/** looping noise through a band (a state-variable filter); its ends are cross-faded */
static FBuf Noise(double fr, double q, int32 Kind, double Sec = 2)
{
	const int32 n = FSkSound::RATE * Sec, x = n / 8; FBuf o; o.SetNumUninitialized(n + x); double lo = 0, bd = 0; const double f = 2 * FMath::Sin(PI * FMath::Min(fr, FSkSound::RATE / 6.5) / FSkSound::RATE);
	for (int32 i = 0; i < n + x; i++) { const double h = Nz() - lo - bd / q; bd += f * h; lo += f * bd; o[i] = Kind == 0 ? lo : Kind == 1 ? bd / q : h; }
	for (int32 i = 0; i < x; i++) { const double k = double(i) / x; o[i] = o[i] * FMath::Sqrt(k) + o[n + i] * FMath::Sqrt(1 - k); }
	o.SetNum(n); return o;
}
enum EWave { SINE, SAW, SQUARE, TRI };
struct FTone { double f, at, dur; EWave w; double vol, to; }; struct FBurst { double at, dur, vol, f; int32 kind; };
static FBuf Sfx1(double Sec, const TArray<FTone>& T, const TArray<FBurst>& B)
{
	const int32 R = FSkSound::RATE; FBuf o; o.SetNumZeroed(Sec * R);
	for (const FTone& t : T) { double ph = 0; const int32 a = t.at * R; for (int32 i = 0; i < int32(t.dur * R) && a + i < o.Num(); i++) { const double s = double(i) / R; ph = FMath::Fmod(ph + (t.to ? t.f * FMath::Pow(t.to / t.f, s / t.dur) : t.f) / R, 1.0); const double w = t.w == SINE ? FMath::Sin(ph * 2 * PI) : t.w == SAW ? ph * 2 - 1 : t.w == SQUARE ? FMath::Sign(0.5 - ph) : 1 - 4 * FMath::Abs(ph - 0.5); o[a + i] += w * t.vol * FMath::Min(1.0, s / 0.008) * FMath::Pow(0.0001 / t.vol, s / t.dur); } }
	for (const FBurst& b : B) { const FBuf n = Noise(b.f, 0.8, b.kind, b.dur); const int32 a = b.at * R; for (int32 i = 0; i < n.Num() && a + i < o.Num(); i++) o[a + i] += n[i] * b.vol * FMath::Pow(0.0001 / b.vol, double(i) / n.Num()); }
	return o;
}
static TArray<FTone> Melody(const TArray<double>& N, double Step, double Last) { TArray<FTone> t; for (int32 i = 0; i < N.Num(); i++) t.Add({ N[i], i * Step, i == N.Num() - 1 ? Last : Step * 1.6, TRI, 0.32, 0 }); return t; }
void FSkSound::FMixer::Make()
{
	auto Eng = [](double Beat, double Depth) { FBuf o; o.SetNumUninitialized(RATE); double lp = 0; for (int32 i = 0; i < RATE; i++) { const double t = double(i) / RATE, x = FMath::Fmod(t * 60, 1.0) * 2 - 1 + 1 - 4 * FMath::Abs(FMath::Fmod(t * 30, 1.0) - 0.5); lp += (x - lp) * 0.13; o[i] = lp * 0.5 * (1 + Depth * FMath::Sin(2 * PI * Beat * t)); } return o; };
	Loop[PROPS] = Eng(12, 0.34); Loop[BUS] = Eng(8, 0.1);
	Loop[WHINE].SetNumUninitialized(RATE); for (int32 i = 0; i < RATE; i++) Loop[WHINE][i] = FMath::Sin(2 * PI * 1200 * i / RATE);
	Loop[CRICKET].SetNumUninitialized(RATE * 3); for (int32 i = 0; i < RATE * 3; i++) { const double t = double(i) / RATE; Loop[CRICKET][i] = FMath::Sin(2 * PI * 4300 * t) * FMath::Max(0.0, FMath::Sign(FMath::Sin(2 * PI * 17 * t)) * 0.5 + 0.5 * FMath::Sin(2 * PI * t * 2 / 3)); }
	Loop[WIND] = Noise(700, 0.5, 1); Loop[RAIN] = Noise(2200, 0.7, 2); Loop[WATER] = Noise(1100, 0.6, 1); Loop[FIRE] = Noise(320, 0.7, 0); Loop[JETN] = Noise(900, 0.5, 1); Loop[RUMBLE] = Noise(140, 0.7, 0); Loop[BURN] = Noise(1600, 0.5, 2);
	Sfx.Add(TEXT("ding"), Sfx1(0.75, { { 880, 0, 0.5, SINE, 0.34, 0 }, { 1320, 0.07, 0.6, SINE, 0.25, 0 } }, {}));
	Sfx.Add(TEXT("pop"), Sfx1(0.2, { { 420, 0, 0.12, SINE, 0.36, 110 } }, { { 0, 0.07, 0.55, 1800, 1 } }));
	Sfx.Add(TEXT("finish"), Sfx1(1.5, Melody({ 523, 659, 784, 1047, 1319 }, 0.13, 0.9), {}));
	Sfx.Add(TEXT("out"), Sfx1(1.1, Melody({ 659, 784, 988, 1319 }, 0.11, 0.7), {}));
	Sfx.Add(TEXT("alarm"), Sfx1(0.85, { { 740, 0, 0.15, SQUARE, 0.09, 0 }, { 988, 0.18, 0.15, SQUARE, 0.09, 0 }, { 740, 0.42, 0.15, SQUARE, 0.09, 0 }, { 988, 0.6, 0.15, SQUARE, 0.09, 0 } }, {}));
	Sfx.Add(TEXT("launch"), Sfx1(0.5, { { 900, 0, 0.35, SAW, 0.05, 260 } }, { { 0, 0.45, 0.32, 2400, 2 } }));
	Sfx.Add(TEXT("boom"), Sfx1(1.4, { { 70, 0, 0.9, SINE, 0.5, 32 } }, { { 0, 1.3, 0.75, 160, 0 }, { 0, 0.25, 0.4, 900, 1 } }));
	Sfx.Add(TEXT("kick"), Sfx1(1.5, { { 48, 0, 1.1, SAW, 0.12, 75 } }, { { 0, 1.4, 0.7, 90, 0 }, { 0, 0.9, 0.35, 380, 1 } }));
	Sfx.Add(TEXT("sonic"), Sfx1(1.1, { { 55, 0, 0.6, SINE, 0.45, 30 }, { 55, 0.13, 0.6, SINE, 0.45, 30 } }, { { 0, 0.9, 0.85, 110, 0 }, { 0, 0.12, 0.5, 700, 1 }, { 0.13, 0.9, 0.85, 110, 0 }, { 0.13, 0.12, 0.5, 700, 1 } }));
	Sfx.Add(TEXT("bark"), Sfx1(0.45, { { 380, 0, 0.11, SAW, 0.32, 170 }, { 380, 0.27, 0.11, SAW, 0.32, 170 } }, { { 0, 0.09, 0.3, 900, 1 }, { 0.27, 0.09, 0.3, 900, 1 } }));
	Sfx.Add(TEXT("crackle"), Sfx1(0.05, {}, { { 0, 0.04, 0.3, 3500, 2 } }));
	for (int32 k = 0; k < 5; k++) { TArray<FTone> t; for (int32 i = 0; i < 2 + k % 3; i++) { const double f = 2400 + FMath::FRand() * 2200; t.Add({ f, i * (0.09 + FMath::FRand() * 0.05), 0.07 + FMath::FRand() * 0.05, SINE, 0.3, f * (1.1 + FMath::FRand() * 0.5) }); } Sfx.Add(FString::Printf(TEXT("bird%d"), k), Sfx1(0.6, t, {})); }
	bReady = true;
}
void FSkSound::Init(UWorld* W)
{
	M = MakeShared<FMixer, ESPMode::ThreadSafe>();
	Async(EAsyncExecution::ThreadPool, [m = M] { m->Make(); });
	Wave.Reset(NewObject<USoundWaveProcedural>());
	Wave->SetSampleRate(RATE); Wave->NumChannels = 1; Wave->Duration = INDEFINITELY_LOOPING_DURATION; Wave->SoundGroup = SOUNDGROUP_Default; Wave->bLooping = false;
	Wave->OnSoundWaveProceduralUnderflow = FOnSoundWaveProceduralUnderflow::CreateLambda([m = M](USoundWaveProcedural* w, int32 n)
	{
		if (!m->bRun) return;
		n = FMath::Max(n, 512); FBuf f; f.SetNumUninitialized(n); m->Mix(f.GetData(), n);
		TArray<int16> s; s.SetNumUninitialized(n); for (int32 i = 0; i < n; i++) s[i] = f[i] * 32000;
		w->QueueAudio((const uint8*)s.GetData(), n * 2);
	});
	if (UAudioComponent* a = UGameplayStatics::SpawnSound2D(W, Wave.Get(), 1, 1, 0, nullptr, true, false)) C = a;
}
void FSkSound::End() { if (M) M->bRun = false; if (C.IsValid()) C->Stop(); Wave.Reset(); }
bool FSkSound::Ready() const { return M && M->bReady; }
void FSkSound::Mix(float* o, int32 n) { M->Mix(o, n); }
void FSkSound::Play(const FString& Ev, double Vol)
{
	if (!bOn || !Ready()) return;
	const FBuf* b = M->Sfx.Find(Ev); if (!b) return;
	FScopeLock _(&M->Lock); if (M->S.Num() < 12) M->S.Add({ b, 0, (float)Vol });
}
void FSkSound::Level(int32 k, double v, double Pitch) { M->L[k].Want = bOn ? v : 0; M->L[k].Pitch = Pitch; }
void FSkSound::Update(double Dt, const FSkHeard& s)
{
	if (!Ready()) return;
	const bool bFly = s.Mode == TEXT("fly"), bOut = s.Mode == TEXT("map") || s.Mode == TEXT("walk"), bJ = bFly && s.bJet, bP = bFly && !s.bJet; const double v = s.Speed, Calm = bOut ? s.Near * (1 - s.Rain) : 0;
	{
		FScopeLock _(&M->Lock);
		Level(PROPS, bP ? (s.bTractor ? 0.17 : 0.21) : 0, (s.bTractor ? 84 + 30 * v : 62 + 26 * v) / 60); Level(BUS, s.Mode == TEXT("drive") ? 0.12 + 0.12 * v : 0, (38 + 55 * v) / 60);
		Level(WHINE, bJ ? 0.012 : bP && s.bTractor ? 0.016 : 0, (bJ ? 2300 + 900 * v : 1150 + 500 * v) / 1200); Level(JETN, bJ ? 0.2 + 0.1 * v : 0, 0.8 + 0.6 * v);
		Level(RUMBLE, bJ ? 0.5 + 0.25 * s.Burner : 0); Level(BURN, bJ ? 0.07 * s.Burner : 0); Level(WIND, bP ? 0.08 + 0.13 * v : bJ ? 0.05 + 0.07 * v : 0, 0.75 + v);
		Level(RAIN, 0.15 * s.Rain * (bOut ? 0.4 + 0.6 * s.Near : 1)); Level(WATER, s.bDropping ? 0.4 : s.bScooping ? 0.32 : 0, s.bScooping && !s.bDropping ? 0.6 : 1); Level(FIRE, 0.4 * s.Fire * s.Fire); Level(CRICKET, 0.035 * Calm * s.Night);
	}
	if (s.Fire > 0.05 && FMath::FRand() < Dt * 16 * s.Fire) Play(TEXT("crackle"), s.Fire * (0.4 + FMath::FRand()));
	if (FMath::FRand() < Dt * 0.55 * Calm * (1 - s.Night)) Play(FString::Printf(TEXT("bird%d"), FMath::RandHelper(5)), 0.1 + FMath::FRand() * 0.1);
}
