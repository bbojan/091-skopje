// Everything heard is made here, nothing recorded: loops and signals synthesised once, mixed into one voice (src/sound.ts).
#pragma once
#include "CoreMinimal.h"
#include "UObject/StrongObjectPtr.h"
#include "Sound/SoundWaveProcedural.h"

class UAudioComponent;

struct FSkHeard { FString Mode; double Speed = 0, Burner = 0, Fire = 0, Rain = 0, Night = 0, Near = 0; bool bTractor = false, bJet = false, bDropping = false, bScooping = false; };

class FSkSound
{
public:
	void Init(UWorld* W);
	void End();
	void Update(double Dt, const FSkHeard& s);
	void Play(const FString& Ev, double Vol = 1);
	/** fills n samples; also used to write a test file */
	void Mix(float* o, int32 n);
	bool Ready() const;
	bool bOn = true;
	static constexpr int32 RATE = 22050;
private:
	struct FMixer; TSharedPtr<FMixer, ESPMode::ThreadSafe> M;
	void Level(int32 k, double v, double Pitch = 1);
	TStrongObjectPtr<USoundWaveProcedural> Wave; TWeakObjectPtr<UAudioComponent> C;
};
