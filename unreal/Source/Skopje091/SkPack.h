// The maps' small form: each array of a baked raw.bin is rounded a little (places to 4 mm, normals to 8 bits), put so that
// it compresses well, and compressed with Oodle. In index.json its reference is then [offset, size, how, size unpacked, width].
//   Tools/pack-maps.sh [id …]
#pragma once
#include "CoreMinimal.h"
#include "Commandlets/Commandlet.h"
#include "SkPack.generated.h"

namespace SkPack
{
	enum EHow { RAW, SPLIT, PLACE, NORMAL, INDEX, INSTANCE, RGB, HEIGHT };
	TArray64<uint8> Encode(EHow How, const uint8* In, int64 n, int32 Width);
	bool Decode(int32 How, const uint8* In, int64 n, int32 Width, TArray64<uint8>& Out); // Out has its size
	/** the largest difference; −1 if a kind that must be exact is not */
	double Differs(EHow How, const uint8* A, const uint8* B, int64 n);
}

UCLASS()
class USkPackCommandlet : public UCommandlet
{
	GENERATED_BODY()
public:
	virtual int32 Main(const FString& Params) override;
};
