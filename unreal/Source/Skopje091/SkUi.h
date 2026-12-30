// The interface in the folk-embroidery style: linen, indigo and wine, cross-stitch bands (index.html). It only shows
// things and tells the app what was pressed; every text and switch is read when drawn, so a new language needs no rebuild.
#pragma once
#include "SkKit.h"
#include "Fonts/SlateFontInfo.h"
#include "Rendering/DrawElements.h"
#include "Styling/SlateTypes.h"
#include "Widgets/SLeafWidget.h"

class ASkApp;
class SOverlay;
class SVerticalBox;

/** draws in a widget's own coordinates */
struct FSkPen
{
	const FGeometry& G; FSlateWindowElementList& E; int32 L; float A; FVector2D Size;
	void Line(const TArray<FVector2D>& P, const FLinearColor& c, double w = 1);
	/** convex, or all visible from its first point */
	void Fan(const TArray<FVector2D>& P, const FLinearColor& c);
	void Disc(const FVector2D& m, double r, const FLinearColor& c);
	void Box(const FSlateBrush* B, const FVector2D& p, const FVector2D& s, const FLinearColor& c = FLinearColor::White);
	void Text(const FString& s, const FVector2D& p, const FSlateFontInfo& F, const FLinearColor& c);
	/** a disc of a texture: Uv gives the texture place of a point */
	void Pic(class UTexture2D* T, const FVector2D& m, double r, TFunctionRef<FVector2D(const FVector2D&)> Uv);
	static FVector2D Measure(const FString& s, const FSlateFontInfo& F);
};
class SSkDraw : public SLeafWidget
{
public:
	using FDraw = TFunction<void(FSkPen&)>;
	SLATE_BEGIN_ARGS(SSkDraw) : _Size(FVector2D(10, 10)) {}
		SLATE_ARGUMENT(FVector2D, Size)
		SLATE_ARGUMENT(FDraw, Draw)
	SLATE_END_ARGS()
	void Construct(const FArguments& A) { Size = A._Size; Draw = A._Draw; SetCanTick(false); }
	virtual FVector2D ComputeDesiredSize(float) const override { return Size; }
	virtual int32 OnPaint(const FPaintArgs&, const FGeometry& G, const FSlateRect&, FSlateWindowElementList& E, int32 L, const FWidgetStyle& S, bool) const override;
private:
	FVector2D Size; FDraw Draw;
};

class FSkUi
{
public:
	static FString Lang;
	static FString T(const FString& Key);
	static FString T(const FString& Key, const TCHAR* Name, const FString& Value) { return T(Key).Replace(*(TEXT("{") + FString(Name) + TEXT("}")), *Value); }
	struct FDev { const TCHAR* Key, *Code, *Profile; TArray<FString> Maps; };
	static const TArray<FDev>& Devs();
	static int32 Dev(const FString& City);
	static FSlateFontInfo Font(double Px, bool bBold = false, int32 Outline = 0, const FLinearColor& Oc = FLinearColor::Black);
	static FSlateFontInfo BadgeFont(double Px);

	void Init(ASkApp* A);
	void End();
	void Tick(double Dt);
	void Say(const TCHAR* K, const FString& s) { Txt.Add(K, s); }
	const FString& Said(const TCHAR* K) const { static const FString E; const FString* s = Txt.Find(K); return s ? *s : E; }
	void SetCity(const FString& Id);
	void Toggle(const FString& M);
	void Close() { Menu.Empty(); }
	/** 0…1: how far a map is; 1 hides the loader */
	void Loading(double f);
	int32 TagAt(const FVector2D& Frac) const;

	bool bHelp = false, bNav = false, bBus = false, bInfo = false, bResult = false, bLoader = true, bHidden = false;
	FString Menu, City = TEXT("skopje");
	double NavA = 0, BusA = 0, Heading = 0, LabelDist = 0; bool bLabels = false;
	TSet<FString> Held;
	double LoadAt = 0;
	/** switches and what is shown, asked for by name */
	TFunction<bool(const FString&)> On; TFunction<void(const FString&)> Pressed;
private:
	using FText_ = TFunction<FString()>; using FCol = TFunction<FLinearColor()>; using FSee = TFunction<bool()>;
	TSharedRef<SWidget> Label(FText_ s, double Px, FCol c, bool bBold = false, bool bWrap = false, double Wrap = 0);
	TSharedRef<SWidget> Say_(const TCHAR* K, double Px = 15, const TCHAR* Col = TEXT("4b3428"));
	TSharedRef<SWidget> Btn(const FString& What, FText_ s, FCol Fill, FCol Ink, double Px, const FMargin& Pad, double R, const TCHAR* Line, FSee See = nullptr, EHorizontalAlignment Al = HAlign_Center, bool bBold = false, bool bHold = false, TSharedPtr<SWidget> Extra = nullptr);
	TSharedRef<SWidget> Card(TSharedRef<SWidget> In, double R = 12);
	TSharedRef<SWidget> Tag(FText_ Code, double Px);
	TSharedRef<SWidget> Shade(TSharedRef<SWidget> In, double N, double R);
	TSharedRef<SWidget> MenuBox(const FString& M, const TArray<TArray<FString>>& Items);
	TSharedRef<SWidget> Help();
	void Labels(FSkPen& P);
	void Tags(FSkPen& P) const;
	void Radar(FSkPen& P) const;
	const FSlateBrush* Brush(const TCHAR* Fill, const TCHAR* Line, double R, double Wd = 1.5);
	const FButtonStyle* Style(double R, const TCHAR* Line);
	ASkApp* App = nullptr;
	TSharedPtr<SOverlay> Root; TSharedPtr<SVerticalBox> Views; TSharedPtr<SWidget> Bar; TMap<FString, TSharedPtr<SWidget>> Anchors, Boxes;
	TMap<FString, FString> Txt; TMap<FString, TSharedPtr<FSlateBrush>> Brushes; TMap<FString, TSharedPtr<FButtonStyle>> Styles;
	double Wake = 6, LoadF = 0, Fade = 0, Clock = 0; TArray<double> Alpha;
	struct FTag { FBox2D r; int32 i; }; mutable TArray<FTag> TagRects; mutable FVector2D TagSpace = FVector2D(1);
};
