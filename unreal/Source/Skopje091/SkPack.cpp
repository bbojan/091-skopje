#include "SkPack.h"
#include "SkData.h"
#include "Async/ParallelFor.h"
#include "Compression/OodleDataCompression.h"
#include "HAL/FileManager.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Policies/CondensedJsonPrintPolicy.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonWriter.h"

DEFINE_LOG_CATEGORY_STATIC(LogSkPack, Log, All);
namespace SkPack
{
	static constexpr double Q = 256, QI = 4096; // steps in a metre; in an instance's turning, size and colour
	static uint32 Zig(int32 v) { return (uint32(v) << 1) ^ uint32(v >> 31); }
	static int32 Zag(uint32 v) { return int32(v >> 1) ^ -int32(v & 1); }

	/** numbers as K columns of deltas (or not), each column as four rows of bytes */
	static void PutInts(const TArray64<int32>& V, int32 K, uint32 DeltaMask, TArray64<uint8>& O)
	{
		const int64 r = V.Num() / K; O.SetNumUninitialized(V.Num() * 4);
		for (int32 k = 0; k < K; k++)
		{
			int32 Last = 0; const bool bD = DeltaMask >> k & 1; uint8* o = O.GetData() + r * 4 * k;
			for (int64 i = 0; i < r; i++) { const int32 v = V[i * K + k]; const uint32 z = Zig(bD ? int32(uint32(v) - uint32(Last)) : v); Last = v; o[i] = z; o[r + i] = z >> 8; o[2 * r + i] = z >> 16; o[3 * r + i] = z >> 24; }
		}
	}
	template <class F> static void GetInts(const uint8* In, int64 n, int32 K, uint32 DeltaMask, F&& Put)
	{
		const int64 r = n / K;
		for (int32 k = 0; k < K; k++)
		{
			int32 Last = 0; const bool bD = DeltaMask >> k & 1; const uint8* p = In + r * 4 * k;
			for (int64 i = 0; i < r; i++) { int32 v = Zag(p[i] | p[r + i] << 8 | p[2 * r + i] << 16 | uint32(p[3 * r + i]) << 24); if (bD) v = int32(uint32(v) + uint32(Last)); Last = v; Put(i, k, v); }
		}
	}
	static bool IsPlace(int32 k) { return k == 3 || k == 7 || k == 11; }
	static constexpr uint32 PLACES = 1 << 3 | 1 << 7 | 1 << 11;

	TArray64<uint8> Encode(EHow How, const uint8* In, int64 n, int32 Wd)
	{
		TArray64<uint8> B; const float* f = (const float*)In;
		if (How == PLACE || How == INSTANCE)
		{
			TArray64<int32> V; V.SetNumUninitialized(n / 4);
			for (int64 i = 0; i < n / 4; i++) V[i] = FMath::RoundToInt32(f[i] * (How == PLACE || IsPlace(i % 16) ? Q : QI));
			PutInts(V, How == PLACE ? 3 : 16, How == PLACE ? 7 : PLACES, B);
		}
		else if (How == INDEX) { TArray64<int32> V((const int32*)In, n / 4); PutInts(V, 1, 1, B); }
		else if (How == NORMAL)
		{
			const int64 r = n / 12; B.SetNumUninitialized(r * 3);
			for (int64 i = 0; i < r; i++) { const FVector3f v = FVector3f(f[i * 3], f[i * 3 + 1], f[i * 3 + 2]).GetSafeNormal(); for (int32 k = 0; k < 3; k++) B[r * k + i] = uint8(int8(FMath::RoundToInt32(v[k] * 127))); }
		}
		else if (How == SPLIT) { const int64 r = n / 4; B.SetNumUninitialized(n); for (int64 i = 0; i < r; i++) for (int32 k = 0; k < 4; k++) B[r * k + i] = In[i * 4 + k]; }
		else if (How == RGB)
		{
			const int64 r = n / 3; B.SetNumUninitialized(n);
			for (int64 i = 0; i < r; i++) for (int32 k = 0; k < 3; k++)
			{
				const int64 y = i / Wd, x = i % Wd; const uint8* p = In + i * 3 + k; const int32 a = x ? p[-3] : 0, b = y ? p[-3 * Wd] : 0, c = x && y ? p[-3 * Wd - 3] : 0;
				B[r * k + i] = uint8(*p - (!y ? a : !x ? b : FMath::Clamp(a + b - c, FMath::Min(a, b), FMath::Max(a, b))));
			}
		}
		else if (How == HEIGHT)
		{
			const int64 r = n / 2; const uint16* h = (const uint16*)In; B.SetNumUninitialized(n);
			for (int64 i = 0; i < r; i++) { const int64 x = i % Wd, y = i / Wd; const int32 a = x ? h[i - 1] : 0, b = y ? h[i - Wd] : 0, c = x && y ? h[i - Wd - 1] : 0; const uint16 d = uint16(h[i] - (a + b - c)), z = uint16(d << 1) ^ uint16(int16(d) >> 15); B[i] = z; B[r + i] = z >> 8; }
		}
		else B = TArray64<uint8>(In, n);
		TArray64<uint8> O; O.SetNumUninitialized(FOodleDataCompression::CompressedBufferSizeNeeded(B.Num()));
		O.SetNum(FOodleDataCompression::Compress(O.GetData(), O.Num(), B.GetData(), B.Num(), FOodleDataCompression::ECompressor::Kraken, FOodleDataCompression::ECompressionLevel::Optimal3));
		return O;
	}

	bool Decode(int32 How, const uint8* In, int64 n, int32 Wd, TArray64<uint8>& Out)
	{
		const int64 m = Out.Num(); TArray64<uint8> B; B.SetNumUninitialized(How == NORMAL ? m / 4 : m);
		if (!m) return true;
		uint8* To = How == RAW ? Out.GetData() : B.GetData();
		if (!FOodleDataCompression::Decompress(To, B.Num(), In, n)) return false;
		float* f = (float*)Out.GetData(); const uint8* b = B.GetData();
		if (How == PLACE) GetInts(b, m / 4, 3, 7, [f](int64 i, int32 k, int32 v) { f[i * 3 + k] = v * float(1 / Q); });
		else if (How == INSTANCE) GetInts(b, m / 4, 16, PLACES, [f](int64 i, int32 k, int32 v) { f[i * 16 + k] = v * float(IsPlace(k) ? 1 / Q : 1 / QI); });
		else if (How == INDEX) { int32* x = (int32*)Out.GetData(); GetInts(b, m / 4, 1, 1, [x](int64 i, int32, int32 v) { x[i] = v; }); }
		else if (How == NORMAL) { const int64 r = m / 12; for (int64 i = 0; i < r; i++) for (int32 k = 0; k < 3; k++) f[i * 3 + k] = int8(b[r * k + i]) / 127.f; }
		else if (How == SPLIT) { const int64 r = m / 4; uint8* o = Out.GetData(); for (int64 i = 0; i < r; i++) for (int32 k = 0; k < 4; k++) o[i * 4 + k] = b[r * k + i]; }
		else if (How == RGB)
		{
			const int64 r = m / 3; uint8* o = Out.GetData();
			for (int64 i = 0; i < r; i++) for (int32 k = 0; k < 3; k++)
			{
				const int64 y = i / Wd, x = i % Wd; uint8* p = o + i * 3 + k; const int32 a = x ? p[-3] : 0, u = y ? p[-3 * Wd] : 0, c = x && y ? p[-3 * Wd - 3] : 0;
				*p = uint8(b[r * k + i] + (!y ? a : !x ? u : FMath::Clamp(a + u - c, FMath::Min(a, u), FMath::Max(a, u))));
			}
		}
		else if (How == HEIGHT) { const int64 r = m / 2; uint16* h = (uint16*)Out.GetData(); for (int64 i = 0; i < r; i++) { const int64 x = i % Wd, y = i / Wd; const uint16 z = b[i] | b[r + i] << 8; const int32 a = x ? h[i - 1] : 0, u = y ? h[i - Wd] : 0, c = x && y ? h[i - Wd - 1] : 0; h[i] = uint16(uint16(z >> 1) ^ uint16(-int32(z & 1))) + a + u - c; } }
		return true;
	}

	double Differs(EHow How, const uint8* A, const uint8* B, int64 n)
	{
		const float* a = (const float*)A, *b = (const float*)B; double d = 0;
		if (How == PLACE || How == INSTANCE) { for (int64 i = 0; i < n / 4; i++) d = FMath::Max(d, FMath::Abs(double(a[i]) - b[i]) * (How == INSTANCE && !IsPlace(i % 16) ? 8 : 1)); return d; }
		if (How == NORMAL) { for (int64 i = 0; i + 2 < n / 4; i += 3) d = FMath::Max(d, (double)(FVector3f(a[i], a[i + 1], a[i + 2]).GetSafeNormal() - FVector3f(b[i], b[i + 1], b[i + 2]).GetSafeNormal()).Size() * 0.2); return d; }
		return FMemory::Memcmp(A, B, n) ? -1 : 0;
	}
}

struct FSkRef { FJ O; FString Key; int64 At, Size; SkPack::EHow How; int32 Wd; TArray64<uint8> Out; double Off = 0; int32 Same = -1; };
static void Collect(const TSharedPtr<FJsonValue>& V, TArray<FSkRef>& L, int64 File)
{
	if (V->Type == EJson::Array) { for (const TSharedPtr<FJsonValue>& e : V->AsArray()) if (e->Type == EJson::Object || e->Type == EJson::Array) Collect(e, L, File); return; }
	if (V->Type != EJson::Object) return;
	static const TSet<FString> Keys = { TEXT("d"), TEXT("b"), TEXT("s"), TEXT("i"), TEXT("p"), TEXT("n"), TEXT("c"), TEXT("u"), TEXT("f"), TEXT("x"), TEXT("xy"), TEXT("h"), TEXT("lift"), TEXT("cls"), TEXT("woods"), TEXT("roofs") };
	const FJ O = V->AsObject(); const bool bMesh = O->HasField(TEXT("v")) && O->HasField(TEXT("x")) && O->HasField(TEXT("p"));
	for (const auto& e : O->Values)
	{
		const FString K(e.Key);
		if (e.Value->Type != EJson::Array || !Keys.Contains(K)) { Collect(e.Value, L, File); continue; }
		const TArray<TSharedPtr<FJsonValue>>& R = e.Value->AsArray();
		if (R.Num() != 2 || R[0]->Type != EJson::Number || R[1]->Type != EJson::Number) { Collect(e.Value, L, File); continue; }
		const double a = R[0]->AsNumber(), n = R[1]->AsNumber();
		if (a < 0 || n < 0 || a != FMath::Floor(a) || n != FMath::Floor(n) || FMath::Fmod(a, 4.0) != 0 || a + n > File) continue;
		using namespace SkPack; EHow H = int64(n) % 4 ? RAW : SPLIT; int32 Wd = 0;
		if (bMesh) H = K == TEXT("p") ? PLACE : K == TEXT("n") ? NORMAL : K == TEXT("x") ? INDEX : SPLIT;
		else if (K == TEXT("d") && O->HasField(TEXT("res"))) { H = RGB; Wd = O->GetIntegerField(TEXT("res")); }
		else if (K == TEXT("d") && O->HasField(TEXT("nx")) && O->HasField(TEXT("cell"))) { H = HEIGHT; Wd = O->GetIntegerField(TEXT("nx")); }
		else if (K == TEXT("b") && O->HasField(TEXT("far"))) H = INSTANCE;
		else if (K == TEXT("cls")) H = RAW;
		else if (K == TEXT("s") || K == TEXT("i") || K == TEXT("woods")) H = INDEX;
		L.Add({ O, K, (int64)a, (int64)n, H, Wd });
	}
}

int32 USkPackCommandlet::Main(const FString& Params)
{
	TArray<FString> Ids, Sw; ParseCommandLine(*Params, Ids, Sw); int32 Bad = 0;
	Ids.RemoveAll([](const FString& s) { return s.StartsWith(TEXT("-")) || s.Contains(TEXT("SkPack")) || s.Contains(TEXT(".uproject")); });
	for (const FString& Id : Ids)
	{
		const double T0 = FPlatformTime::Seconds(); const FString Dir = FPaths::ConvertRelativePathToFull(FPaths::ProjectDir() / TEXT("Maps") / Id), Bin = Dir / TEXT("raw.bin"), Ix = Dir / TEXT("index.json");
		FString S; FJ J; if (FFileHelper::LoadFileToString(S, *Ix)) FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(S), J);
		if (!J || J->HasField(TEXT("packed"))) continue;
		TArray64<uint8> Raw; if (!FFileHelper::LoadFileToArray(Raw, *Bin)) { Bad++; continue; }
		TArray<FSkRef> L; Collect(MakeShared<FJsonValueObject>(J), L, Raw.Num());
		L.Sort([](const FSkRef& a, const FSkRef& b) { return a.At != b.At ? a.At < b.At : a.Size < b.Size; }); // empty ones first
		// the references must fill the file: none missing, none that is something else
		int64 End = 0; bool bOk = L.Num() > 0;
		for (int32 i = 0; i < L.Num(); i++) { FSkRef& r = L[i]; if (i && r.Size && L[i - 1].At == r.At && L[i - 1].Size == r.Size && L[i - 1].How == r.How) { r.Same = L[i - 1].Same < 0 ? i - 1 : L[i - 1].Same; continue; } if (r.At < End || r.At - End > 3) { UE_LOG(LogSkPack, Error, TEXT("%s: %s at %lld, but the last ended at %lld"), *Id, *r.Key, r.At, End); bOk = false; break; } End = r.At + r.Size; }
		if (!bOk || Raw.Num() - End > 3) { UE_LOG(LogSkPack, Error, TEXT("%s: not packed (%lld of %lld bytes known)"), *Id, End, Raw.Num()); Bad++; continue; }
		ParallelFor(L.Num(), [&](int32 i)
		{
			FSkRef& r = L[i]; const uint8* p = Raw.GetData() + r.At; if (!r.Size || r.Same >= 0) return;
			auto Try = [&](SkPack::EHow h) { TArray64<uint8> o = SkPack::Encode(h, p, r.Size, r.Wd); if (!r.Out.Num() || o.Num() < r.Out.Num()) { r.Out = MoveTemp(o); r.How = h; } };
			const SkPack::EHow h = r.How; Try(h); if (h == SkPack::SPLIT) Try(SkPack::RAW);
			TArray64<uint8> Back; Back.SetNumUninitialized(r.Size);
			r.Off = SkPack::Decode(r.How, r.Out.GetData(), r.Out.Num(), r.Wd, Back) ? SkPack::Differs(r.How, p, Back.GetData(), r.Size) : -1;
		}, EParallelForFlags::Unbalanced);
		double Off = 0; TArray64<uint8> Out; TMap<int32, FInt64Vector2> By;
		for (FSkRef& r : L)
		{
			if (r.Same >= 0) { r.O->SetArrayField(r.Key, L[r.Same].O->GetArrayField(L[r.Same].Key)); continue; } // two names for one array
			if (r.Off < 0) bOk = false;
			Off = FMath::Max(Off, r.Off); TArray<TSharedPtr<FJsonValue>> v; for (const double d : { double(Out.Num()), double(r.Out.Num()), double(r.How), double(r.Size), double(r.Wd) }) v.Add(MakeShared<FJsonValueNumber>(d));
			r.O->SetArrayField(r.Key, v); Out.Append(r.Out); FInt64Vector2& b = By.FindOrAdd(r.How); b.X += r.Size; b.Y += r.Out.Num();
		}
		if (!bOk || Off > 0.02) { UE_LOG(LogSkPack, Error, TEXT("%s: not packed, it differs (%.4f)"), *Id, Off); Bad++; continue; }
		J->SetNumberField(TEXT("packed"), 1);
		FString T; const auto Wr = TJsonWriterFactory<TCHAR, TCondensedJsonPrintPolicy<TCHAR>>::Create(&T); FJsonSerializer::Serialize(J.ToSharedRef(), Wr);
		if (!FFileHelper::SaveArrayToFile(Out, *(Bin + TEXT(".new"))) || !FFileHelper::SaveStringToFile(T, *(Ix + TEXT(".new")), FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM)) { Bad++; continue; }
		IFileManager::Get().Move(*Bin, *(Bin + TEXT(".new"))); IFileManager::Get().Move(*Ix, *(Ix + TEXT(".new")));
		FString W0; for (const auto& b : By) W0 += FString::Printf(TEXT(" %d: %.0f→%.0f"), b.Key, b.Value.X / 1e6, b.Value.Y / 1e6);
		UE_LOG(LogSkPack, Display, TEXT("PACK %s %.0f → %.0f MB, off by %.4f at most, %.1f s (%s)"), *Id, Raw.Num() / 1e6, Out.Num() / 1e6, Off, FPlatformTime::Seconds() - T0, *W0);
	}
	return Bad;
}
