#include "SkUi.h"
#include "SkApp.h"
#include "SkMap.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/Texture2D.h"
#include "Fonts/FontMeasure.h"
#include "Framework/Application/SlateApplication.h"
#include "GeomTools.h"
#include "Brushes/SlateRoundedBoxBrush.h"
#include "Styling/CoreStyle.h"
#include "Widgets/Images/SImage.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SScrollBox.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SOverlay.h"
#include "Widgets/Text/STextBlock.h"

#define TX(s) FText::FromString(s)
static const TCHAR* LINEN = TEXT("f4ede0"), *HI = TEXT("fbf6ee"), *INDIGO = TEXT("1f2a44"), *WINE = TEXT("7a1f1a"), *INK = TEXT("4b3428");
static FLinearColor Al(const FLinearColor& c, double a) { return FLinearColor(c.R, c.G, c.B, a); }
static FVector2D Rot(const FVector2D& v, double a) { const double c = FMath::Cos(a), s = FMath::Sin(a); return FVector2D(v.X * c - v.Y * s, v.X * s + v.Y * c); }

// ---------------------------------------------------------------- drawing
int32 SSkDraw::OnPaint(const FPaintArgs&, const FGeometry& G, const FSlateRect&, FSlateWindowElementList& E, int32 L, const FWidgetStyle& S, bool) const
{
	FSkPen P{ G, E, L, S.GetColorAndOpacityTint().A, FVector2D(G.GetLocalSize()) };
	if (Draw) Draw(P);
	return P.L;
}
void FSkPen::Line(const TArray<FVector2D>& P, const FLinearColor& c, double w)
{
	if (P.Num() < 2) return;
	TArray<FVector2f> q; q.Reserve(P.Num()); for (const FVector2D& p : P) q.Add(FVector2f(p));
	FSlateDrawElement::MakeLines(E, ++L, G.ToPaintGeometry(), MoveTemp(q), ESlateDrawEffect::None, Al(c, c.A * A), true, w);
}
static FSlateResourceHandle White() { return FSlateApplication::Get().GetRenderer()->GetResourceHandle(*FCoreStyle::Get().GetBrush("WhiteBrush")); }
void FSkPen::Fan(const TArray<FVector2D>& P, const FLinearColor& c)
{
	if (P.Num() < 3) return;
	TArray<FSlateVertex> v; TArray<SlateIndex> x; const FColor k = Al(c, c.A * A).ToFColorSRGB();
	for (const FVector2D& p : P) v.Add(FSlateVertex::Make<ESlateVertexRounding::Disabled>(G.GetAccumulatedRenderTransform(), FVector2f(p), FVector2f(0.5f, 0.5f), k));
	for (int32 i = 1; i + 1 < P.Num(); i++) { x.Add(0); x.Add(i); x.Add(i + 1); }
	FSlateDrawElement::MakeCustomVerts(E, ++L, White(), v, x, nullptr, 0, 0);
}
static TArray<FVector2D> Round(const FVector2D& m, double r, int32 n = 48, bool bClose = false) { TArray<FVector2D> p; for (int32 i = 0; i < n + bClose; i++) p.Add(m + FVector2D(FMath::Cos(i * 2 * PI / n), FMath::Sin(i * 2 * PI / n)) * r); return p; }
void FSkPen::Disc(const FVector2D& m, double r, const FLinearColor& c) { Fan(Round(m, r, FMath::Clamp((int32)r * 2, 12, 64)), c); }
void FSkPen::Box(const FSlateBrush* B, const FVector2D& p, const FVector2D& s, const FLinearColor& c) { FSlateDrawElement::MakeBox(E, ++L, G.ToPaintGeometry(FVector2f(s), FSlateLayoutTransform(FVector2f(p))), B, ESlateDrawEffect::None, Al(B->GetTint(FWidgetStyle()) * c, c.A * A)); }
void FSkPen::Text(const FString& s, const FVector2D& p, const FSlateFontInfo& F, const FLinearColor& c)
{
	FSlateFontInfo f = F; f.OutlineSettings.OutlineColor.A *= c.A * A;
	FSlateDrawElement::MakeText(E, ++L, G.ToPaintGeometry(FVector2f(1000, 100), FSlateLayoutTransform(FVector2f(p))), s, f, ESlateDrawEffect::None, Al(c, c.A * A));
}
FVector2D FSkPen::Measure(const FString& s, const FSlateFontInfo& F) { return FVector2D(FSlateApplication::Get().GetRenderer()->GetFontMeasureService()->Measure(s, F)); }
void FSkPen::Pic(UTexture2D* T, const FVector2D& m, double r, TFunctionRef<FVector2D(const FVector2D&)> Uv)
{
	if (!T) return;
	static FSlateBrush B; B.SetResourceObject(T); B.ImageSize = FVector2D(T->GetSizeX(), T->GetSizeY());
	TArray<FSlateVertex> v; TArray<SlateIndex> x; const TArray<FVector2D> P = Round(m, r, 64); const FColor k = FLinearColor(1, 1, 1, A).ToFColorSRGB();
	for (const FVector2D& p : P) v.Add(FSlateVertex::Make<ESlateVertexRounding::Disabled>(G.GetAccumulatedRenderTransform(), FVector2f(p), FVector2f(Uv(p)), k));
	for (int32 i = 1; i + 1 < P.Num(); i++) { x.Add(0); x.Add(i); x.Add(i + 1); }
	FSlateDrawElement::MakeCustomVerts(E, ++L, FSlateApplication::Get().GetRenderer()->GetResourceHandle(B), v, x, nullptr, 0, 0);
}

// ---------------------------------------------------------------- texts and fonts
FString FSkUi::Lang = TEXT("mk");
FString FSkUi::T(const FString& Key)
{
	const FJ S = Sk::Obj(Sk::App(), TEXT("str")); FString v = Sk::Str(Sk::Obj(S, *Lang), *Key);
	if (v.IsEmpty()) v = Sk::Str(Sk::Obj(S, TEXT("en")), *Key);
	if (v.IsEmpty()) return Key;
	FString o; for (const TCHAR c : v) if (c != 0xFE0F) o.AppendChar(c); // no variation selectors: the font has only one form
	return o;
}
const TArray<FSkUi::FDev>& FSkUi::Devs()
{
	static const TArray<FDev> D = { { TEXT("me"), TEXT("091"), TEXT("bojanb"), {} }, { TEXT("me.riste"), TEXT("043"), TEXT("ristes"), { TEXT("kavadarci"), TEXT("negotino"), TEXT("demirkapija") } },
		{ TEXT("me.branko"), TEXT("031"), TEXT("slavkovbranko"), { TEXT("kratovo") } }, { TEXT("me.kalina"), TEXT("092"), TEXT("kalina-jovanovska-468281304"), { TEXT("stip"), TEXT("strumica") } },
		{ TEXT("me.filip"), TEXT("034"), TEXT("filip-kalkovaliev-26a189109"), { TEXT("valandovo") } } };
	return D;
}
int32 FSkUi::Dev(const FString& Id) { for (int32 i = 0; i < Devs().Num(); i++) if (Devs()[i].Maps.Contains(Id)) return i; return 0; }
static TSharedPtr<const FCompositeFont> Faces(int32 k)
{
	static TSharedPtr<const FCompositeFont> F[3];
	if (F[k]) return F[k];
	const FString S = TEXT("/System/Library/Fonts/Supplemental/");
	auto Has = [](const FString& a, const FString& b) { return FPaths::FileExists(a) ? a : b; };
	const FString Fall = FPaths::EngineContentDir() / TEXT("Slate/Fonts/Roboto-Bold.ttf");
	const FString Main[3] = { Has(S + TEXT("Georgia.ttf"), Fall), Has(S + TEXT("Georgia Bold.ttf"), Fall), Has(S + TEXT("Arial Black.ttf"), Fall) };
	TSharedRef<FStandaloneCompositeFont> C = MakeShared<FStandaloneCompositeFont>();
	C->DefaultTypeface.AppendFont(TEXT("Regular"), Main[k], EFontHinting::Default, EFontLoadingPolicy::LazyLoad);
	const FString Emo = TEXT("/System/Library/Fonts/Apple Color Emoji.ttc"), Sym = S + TEXT("Arial Unicode.ttf");
	if (FPaths::FileExists(Emo))
	{
		FCompositeSubFont& E = C->SubTypefaces.AddDefaulted_GetRef(); E.Typeface.AppendFont(TEXT("Regular"), Emo, EFontHinting::None, EFontLoadingPolicy::LazyLoad);
		for (const auto& r : TArray<TPair<int32, int32>>{ { 0x1F000, 0x1FBFF }, { 0x23E9, 0x23FF }, { 0x2600, 0x2604 }, { 0x2614, 0x2614 }, { 0x26A1, 0x26A1 }, { 0x2699, 0x2699 }, { 0x2708, 0x2708 }, { 0x2728, 0x2728 }, { 0x2744, 0x2744 }, { 0x200D, 0x200D } }) E.CharacterRanges.Add(FInt32Range(FInt32RangeBound::Inclusive(r.Key), FInt32RangeBound::Inclusive(r.Value)));
	}
	if (FPaths::FileExists(Sym)) C->FallbackTypeface.Typeface.AppendFont(TEXT("Regular"), Sym, EFontHinting::Default, EFontLoadingPolicy::LazyLoad);
	return F[k] = C;
}
FSlateFontInfo FSkUi::Font(double Px, bool bBold, int32 Outline, const FLinearColor& Oc) { return FSlateFontInfo(Faces(bBold), Px * 0.75, TEXT("Regular"), FFontOutlineSettings(Outline, Oc)); }
FSlateFontInfo FSkUi::BadgeFont(double Px) { return FSlateFontInfo(Faces(2), Px * 0.75, TEXT("Regular")); }

/** Slate gives Apple's colour emoji half their width: room is added after each one that has text behind it */
static FString Emo(const FString& In)
{
	if (In.IsEmpty()) return In;
	const FString s = In.Replace(TEXT("\u200D🤝\u200D"), TEXT("")); FString o;
	for (int32 i = 0; i < s.Len(); i++)
	{
		const TCHAR c = s[i]; o.AppendChar(c); bool b = false;
		if (c >= 0xD83C && c <= 0xD83E && i + 1 < s.Len()) { o.AppendChar(s[++i]); b = true; }
		else b = (c >= 0x23E9 && c <= 0x23FF) || (c >= 0x2600 && c <= 0x2604) || c == 0x2699 || c == 0x26A1 || c == 0x2708 || c == 0x2744 || c == 0x2728;
		if (b) o += i + 1 < s.Len() ? TEXT("  ") : TEXT("\u00A0\u00A0"); // alone: to the middle again
	}
	return o;
}
/** outlined text has no colour emoji (they come out as boxes): left out */
static FString NoEmo(const FString& In)
{
	FString o;
	for (int32 i = 0; i < In.Len(); i++) { const TCHAR c = In[i]; if (c >= 0xD83C && c <= 0xD83E) i++; else if (!((c >= 0x23E9 && c <= 0x23FF) || (c >= 0x2600 && c <= 0x27BF) || c == 0x200D || c == 0xFE0F)) o.AppendChar(c); }
	return o.TrimStartAndEnd();
}

// ---------------------------------------------------------------- pieces
const FSlateBrush* FSkUi::Brush(const TCHAR* Fill, const TCHAR* Line, double R, double Wd)
{
	const FString K = FString::Printf(TEXT("%s|%s|%.0f|%.1f"), Fill, Line, R, Wd);
	TSharedPtr<FSlateBrush>& B = Brushes.FindOrAdd(K);
	if (!B) B = MakeShared<FSlateRoundedBoxBrush>(Hex(Fill), (float)R, Hex(Line), (float)Wd);
	return B.Get();
}
const FButtonStyle* FSkUi::Style(double R, const TCHAR* Line)
{
	TSharedPtr<FButtonStyle>& S = Styles.FindOrAdd(FString::Printf(TEXT("%.0f|%s"), R, Line));
	if (!S)
	{
		S = MakeShared<FButtonStyle>(); auto B = [&](double k) { return FSlateRoundedBoxBrush(FLinearColor(k, k, k, 1), (float)R, Hex(Line), 1.5f); };
		S->SetNormal(B(1)).SetHovered(B(1.12)).SetPressed(B(0.85)).SetNormalPadding(0).SetPressedPadding(FMargin(0, 1, 0, -1));
	}
	return S.Get();
}
TSharedRef<SWidget> FSkUi::Label(FText_ s, double Px, FCol c, bool bBold, bool bWrap, double Wrap)
{
	return SNew(STextBlock).Text_Lambda([s] { return TX(Emo(s())); }).Font(Font(Px, bBold)).ColorAndOpacity_Lambda([c] { return FSlateColor(c()); }).AutoWrapText(bWrap).WrapTextAt(Wrap).Visibility(EVisibility::HitTestInvisible);
}
TSharedRef<SWidget> FSkUi::Shade(TSharedRef<SWidget> In, double N, double R)
{
	return SNew(SOverlay).Visibility(EVisibility::SelfHitTestInvisible)
		+ SOverlay::Slot().Padding(N, N, -N, -N)[SNew(SImage).Image(Brush(INK, INK, R, 0)).ColorAndOpacity(FLinearColor(1, 1, 1, 0.35)).Visibility(EVisibility::HitTestInvisible)]
		+ SOverlay::Slot()[In];
}
TSharedRef<SWidget> FSkUi::Say_(const TCHAR* K, double Px, const TCHAR* Col)
{
	const FString Key = K; const FLinearColor c = Hex(Col);
	return SNew(SBox).Padding(4, 0).VAlign(VAlign_Center).Visibility_Lambda([this, Key] { return Txt.FindRef(Key).IsEmpty() ? EVisibility::Collapsed : EVisibility::HitTestInvisible; })
		[Shade(SNew(SBorder).BorderImage(Brush(HI, INK, 9)).Padding(FMargin(12, 5))[Label([this, Key] { return Txt.FindRef(Key); }, Px, [c] { return c; }, true)], 2, 9)];
}
TSharedRef<SWidget> FSkUi::Tag(FText_ Code, double Px)
{
	return SNew(SBox).VAlign(VAlign_Center)[Shade(SNew(SBorder).BorderImage(Brush(TEXT("e8703a"), INK, Px / 3 + 1)).Padding(FMargin(Px * 0.4, Px * 0.12))
		[SNew(STextBlock).Text_Lambda([Code] { return TX(Code()); }).Font(BadgeFont(Px)).ColorAndOpacity(Hex(HI))], 2, Px / 3 + 1)];
}
TSharedRef<SWidget> FSkUi::Btn(const FString& What, FText_ s, FCol Fill, FCol Ink, double Px, const FMargin& Pad, double R, const TCHAR* Line, FSee See, EHorizontalAlignment Ha, bool bBold, bool bHold, TSharedPtr<SWidget> Extra)
{
	TSharedRef<SHorizontalBox> In = SNew(SHorizontalBox);
	if (Extra && Ha == HAlign_Left) { In->AddSlot().AutoWidth().VAlign(VAlign_Center).Padding(0, 0, 10, 0)[Extra.ToSharedRef()]; Extra = nullptr; }
	In->AddSlot().FillWidth(1).HAlign(Ha).VAlign(VAlign_Center)[Label(s, Px, Ink, bBold)];
	if (Extra) In->AddSlot().AutoWidth().VAlign(VAlign_Center).Padding(14, 0, 0, 0)[Extra.ToSharedRef()];
	TSharedRef<SButton> B = SNew(SButton).ButtonStyle(Style(R, Line)).ContentPadding(Pad).IsFocusable(false).HAlign(HAlign_Fill).VAlign(VAlign_Center).Cursor(EMouseCursor::Hand)
		.ButtonColorAndOpacity_Lambda([Fill] { return FSlateColor(Fill()); })
		.Visibility_Lambda([See] { return !See || See() ? EVisibility::Visible : EVisibility::Collapsed; })
		.OnClicked_Lambda([this, What, bHold] { Wake = 5; if (!bHold && Pressed) Pressed(What); return FReply::Handled(); })
		.OnPressed_Lambda([this, What, bHold] { if (bHold) Held.Add(What); }).OnReleased_Lambda([this, What] { Held.Remove(What); })[In];
	Anchors.Add(What, B);
	return B;
}
TSharedRef<SWidget> FSkUi::Card(TSharedRef<SWidget> In, double R)
{
	auto Band = [] { return SNew(SSkDraw).Size(FVector2D(27, 8)).Draw([](FSkPen& P) // crosses, two wine and one indigo
	{
		const FLinearColor c[3] = { Hex(WINE), Hex(WINE), Hex(INDIGO) };
		int32 k = 0; for (double x = 4.5; x < P.Size.X - 3; x += 9, k++) { const int32 L = P.L; P.Line({ { x - 2.6, 1.4 }, { x + 2.6, 6.6 } }, c[k % 3], 1.5); P.L = L; P.Line({ { x + 2.6, 1.4 }, { x - 2.6, 6.6 } }, c[k % 3], 1.5); P.L = L; }
		P.L++;
	}); };
	return Shade(SNew(SBorder).BorderImage(Brush(LINEN, INDIGO, R)).Padding(FMargin(9, 6)).Visibility(EVisibility::Visible)
		[SNew(SVerticalBox) + SVerticalBox::Slot().AutoHeight()[Band()] + SVerticalBox::Slot().FillHeight(1).Padding(0, 5)[In] + SVerticalBox::Slot().AutoHeight()[Band()]], 3, R);
}
static TFunction<FLinearColor()> C(const TCHAR* h, double a = 1) { const FLinearColor c = Al(Hex(h), a); return [c] { return c; }; }

TSharedRef<SWidget> FSkUi::MenuBox(const FString& M, const TArray<TArray<FString>>& Items)
{
	TSharedRef<SVerticalBox> V = SNew(SVerticalBox);
	for (const TArray<FString>& i : Items)
	{
		const FString W0 = i[0], K = i[1]; TSharedPtr<SWidget> Sw;
		if (i.Num() > 2) Sw = SNew(SSkDraw).Size(FVector2D(32, 18)).Draw([this, W0](FSkPen& P) { const bool b = On && On(W0); P.Box(Brush(b ? INDIGO : LINEN, INDIGO, 9), FVector2D(0), FVector2D(32, 18)); P.Disc(FVector2D(b ? 23 : 9, 9), 5, Hex(b ? HI : INDIGO)); });
		V->AddSlot().AutoHeight().Padding(0, 2)[Btn(W0, [this, W0, K] { const FString s = Txt.FindRef(W0); return s.IsEmpty() ? T(K) : s; }, C(HI), C(INDIGO), 13, FMargin(12, 6), 6, INDIGO, nullptr, HAlign_Left, false, false, nullptr)];
		if (Sw) V->GetChildren()->GetChildAt(V->GetChildren()->Num() - 1); // the switch is drawn over the button's right end
		if (Sw) { TSharedRef<SWidget> B = V->GetChildren()->GetChildAt(V->GetChildren()->Num() - 1); V->RemoveSlot(B); V->AddSlot().AutoHeight().Padding(0, 2)[SNew(SBox).MinDesiredWidth(270)[SNew(SOverlay) + SOverlay::Slot()[B] + SOverlay::Slot().HAlign(HAlign_Right).VAlign(VAlign_Center).Padding(0, 0, 10, 0)[SNew(SBox).Visibility(EVisibility::HitTestInvisible)[Sw.ToSharedRef()]]]]; }
	}
	if (M == TEXT("places")) Views = V;
	return Card(V);
}
static FString CityOf(const FString& Id, const TCHAR* k) { return Sk::Str(Sk::Obj(Sk::Obj(Sk::App(), TEXT("cities")), *Id), k); }

void FSkUi::Init(ASkApp* A)
{
	App = A;
	auto Is = [this](const TCHAR* m) { const FString s = m; return [this, s] { return App->Mode == s; }; };
	auto See = [](TFunction<bool()> f) { return TAttribute<EVisibility>::CreateLambda([f] { return f() ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; }); };
	auto SeeAll = [](TFunction<bool()> f) { return TAttribute<EVisibility>::CreateLambda([f] { return f() ? EVisibility::HitTestInvisible : EVisibility::Collapsed; }); };
	auto Key = [](const TCHAR* k) { const FString s = k; return [s] { return T(s); }; };
	auto Lit = [](const TCHAR* k) { const FString s = k; return [s] { return s; }; };
	const FMargin Sm(12, 6);
	SAssignNew(Root, SOverlay).Visibility_Lambda([this] { return bHidden ? EVisibility::Collapsed : EVisibility::SelfHitTestInvisible; });
	auto Slot = [this](EHorizontalAlignment h, EVerticalAlignment v, const FMargin& p, TSharedRef<SWidget> w) { Root->AddSlot().HAlign(h).VAlign(v).Padding(p)[w]; };

	// names on the map; the badges of the Macedonia view; the big words in the middle
	Slot(HAlign_Fill, VAlign_Fill, 0, SNew(SBox).Visibility(EVisibility::HitTestInvisible)[SNew(SSkDraw).Draw([this](FSkPen& P)
	{
		if (App->Mode == TEXT("country")) { Tags(P); return; }
		Labels(P);
		const FString f = NoEmo(Said(App->Mode == TEXT("walk") ? TEXT("wflash") : TEXT("flash")));
		if (!f.IsEmpty() && App->Mode != TEXT("map")) { const FSlateFontInfo F = Font(27, true, 3, Hex(INK)); const FVector2D s = FSkPen::Measure(f, F); P.Text(f, FVector2D((P.Size.X - s.X) / 2, P.Size.Y * 0.34), F, Hex(HI)); }
	})]);

	// the badge, the city menu
	Slot(HAlign_Left, VAlign_Top, FMargin(22, 18), SNew(SHorizontalBox).Visibility(See([this] { return App->Mode == TEXT("map") || App->Mode == TEXT("country"); }))
		+ SHorizontalBox::Slot().AutoWidth()[Shade(Btn(TEXT("city"), [this] { return CityOf(City, TEXT("name")) + TEXT(" ▾"); }, C(HI, 0.94), C(INK), 28, FMargin(14, 7), 14, INK, nullptr, HAlign_Left, true, false, Tag([this] { return CityOf(City, TEXT("code")); }, 19)), 3, 14)]
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(12, 0)[SNew(SBox).WidthOverride(34).HeightOverride(34)[Btn(TEXT("help"), Lit(TEXT("?")), C(INK), C(HI), 17, 0, 17, HI)]]);
	{
		TSharedRef<SVerticalBox> L = SNew(SVerticalBox);
		for (const TSharedPtr<FJsonValue>& V : Sk::App()->GetArrayField(TEXT("order")))
		{
			const FString Id = V->AsString(); if (!FSkBake::Has(Id)) continue;
			const FString Nm = CityOf(Id, TEXT("name")), Cd = CityOf(Id, TEXT("code"));
			L->AddSlot().AutoHeight().Padding(0, 2)[Btn(TEXT("city:") + Id, [Nm] { return Nm; }, [this, Id] { return Hex(City == Id ? INDIGO : HI); }, [this, Id] { return Hex(City == Id ? HI : INDIGO); }, 16, FMargin(9, 6), 6, INDIGO, nullptr, HAlign_Left, false, false, Tag([Cd] { return Cd; }, 11))];
		}
		Boxes.Add(TEXT("city"), Card(SNew(SBox).WidthOverride(300)[SNew(SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 5)[SNew(SBox).HeightOverride(92)[SNew(SHorizontalBox)
				+ SHorizontalBox::Slot().FillWidth(0.7).Padding(0, 0, 5, 0)[Btn(TEXT("country"), Key(TEXT("country.title")), C(INDIGO), C(HI), 19, Sm, 6, INDIGO, nullptr, HAlign_Center, true)]
				+ SHorizontalBox::Slot().FillWidth(0.3)[Btn(TEXT("f15"), Lit(TEXT("✈ F-15")), C(INDIGO), C(HI), 15, FMargin(2), 6, INDIGO, nullptr, HAlign_Center, true)]]]
			+ SVerticalBox::Slot().AutoHeight()[SNew(SBox).MaxDesiredHeight(430)[SNew(SScrollBox) + SScrollBox::Slot()[L]]]]));
	}
	Boxes.Add(TEXT("places"), MenuBox(TEXT("places"), {}));
	Boxes.Add(TEXT("tools"), MenuBox(TEXT("tools"), { { TEXT("share"), TEXT("share") }, { TEXT("shot"), TEXT("bar.shot") }, { TEXT("live"), TEXT("bar.live"), TEXT("1") }, { TEXT("names"), TEXT("bar.names"), TEXT("1") }, { TEXT("sound"), TEXT("bar.sound"), TEXT("1") }, { TEXT("fps"), TEXT("bar.fps"), TEXT("1") }, { TEXT("menu:gfx"), TEXT("bar.gfx") }, { TEXT("menu:ctl"), TEXT("bar.controls") } }));
	Boxes.Add(TEXT("gfx"), MenuBox(TEXT("gfx"), { { TEXT("menu:tools"), TEXT("bar.back") }, { TEXT("ink"), TEXT("bar.ink"), TEXT("1") }, { TEXT("quality"), TEXT("quality.auto") }, { TEXT("smooth"), TEXT("bar.smooth"), TEXT("1") }, { TEXT("stream"), TEXT("bar.stream"), TEXT("1") }, { TEXT("traffic"), TEXT("bar.traffic"), TEXT("1") } }));
	Boxes.Add(TEXT("ctl"), MenuBox(TEXT("ctl"), { { TEXT("menu:tools"), TEXT("bar.back") }, { TEXT("invert"), TEXT("bar.invert"), TEXT("1") }, { TEXT("invertPlane"), TEXT("bar.invertPlane"), TEXT("1") } }));
	TArray<TArray<FString>> Ls;
	for (const TSharedPtr<FJsonValue>& V : Sk::App()->GetArrayField(TEXT("langs"))) Ls.Add({ TEXT("lang:") + V->AsArray()[0]->AsString(), V->AsArray()[1]->AsString() });
	Boxes.Add(TEXT("lang"), MenuBox(TEXT("lang"), Ls));
	{
		TSharedRef<SVerticalBox> L = SNew(SVerticalBox);
		for (int32 i = 0; i < Devs().Num(); i++) { const FString Cd = Devs()[i].Code, K = Devs()[i].Key; L->AddSlot().AutoHeight().Padding(0, 2)[SNew(SBox).MinDesiredWidth(250)[Btn(FString::Printf(TEXT("dev:%d"), i), [K] { return T(K); }, C(HI), C(INDIGO), 16, FMargin(9, 6), 6, INDIGO, nullptr, HAlign_Left, false, false, Tag([Cd] { return Cd; }, 11))]]; }
		Boxes.Add(TEXT("devs"), Card(L));
	}

	// the bar
	{
		TSharedRef<SHorizontalBox> H = SNew(SHorizontalBox);
		const TCHAR* It[10][2] = { { TEXT("places"), TEXT("bar.places") }, { TEXT("view:overview"), TEXT("v.overview") }, { TEXT("fly"), TEXT("bar.fly") }, { TEXT("walk"), TEXT("bar.walk") }, { TEXT("bus"), TEXT("bar.bus") }, { TEXT("time"), TEXT("") }, { TEXT("weather"), TEXT("") }, { TEXT("season"), TEXT("") }, { TEXT("tools"), TEXT("bar.tools") }, { TEXT("lang"), TEXT("") } };
		for (auto& i : It)
		{
			const FString w = i[0], k = i[1]; const bool bF = w == TEXT("fly");
			H->AddSlot().AutoWidth().Padding(3, 0)[Btn(w, [this, w, k] { return k.IsEmpty() ? Txt.FindRef(w) : T(k); }, C(bF ? WINE : HI), C(bF ? HI : INDIGO), 13, Sm, 6, bF ? WINE : INDIGO, w == TEXT("bus") ? FSee([this] { return App->HasBuses(); }) : FSee())];
		}
		auto Fd = [this] { return FSlateColor(FLinearColor(1, 1, 1, FMath::Clamp(Wake, 0.0, 1.0))); };
		Bar = SNew(SOverlay).Visibility(See(Is(TEXT("map"))))
			+ SOverlay::Slot().Padding(3, 3, -3, -3)[SNew(SImage).Image(Brush(INK, INK, 12, 0)).Visibility(EVisibility::HitTestInvisible).ColorAndOpacity_Lambda([this] { return FSlateColor(FLinearColor(1, 1, 1, 0.35 * FMath::Clamp(Wake, 0.0, 1.0))); })]
			+ SOverlay::Slot()[SNew(SBorder).BorderImage(Brush(LINEN, INDIGO, 12)).BorderBackgroundColor_Lambda(Fd).Padding(FMargin(8, 9))[H]];
		Slot(HAlign_Left, VAlign_Bottom, FMargin(18), Bar.ToSharedRef());
	}

	// flying and driving
	auto Fly = [this] { return App->Mode == TEXT("fly"); };
	auto Top = [&](const TCHAR* w, FText_ s, FSee v, bool bGame = false) { const FString W0 = w; return SNew(SBox).Padding(4, 0).VAlign(VAlign_Center)[Btn(W0, s, [this, W0, bGame] { return Hex(bGame && On(W0) ? TEXT("f7d83c") : HI); }, C(INK), 14, FMargin(12, 6), 9, INK, v, HAlign_Center, true)]; };
	auto Arrow = [](FSkPen& P, const FVector2D& m, double k, double a) { TArray<FVector2D> p; for (const FVector2D& v : { FVector2D(0, -17), FVector2D(12, 12), FVector2D(0, 5), FVector2D(-12, 12) }) p.Add(m + Rot(v * k, a)); P.Fan(p, Hex(TEXT("d8322a"))); };
	Slot(HAlign_Center, VAlign_Top, FMargin(0, 16), SNew(SVerticalBox).Visibility(See([this] { return App->Mode == TEXT("fly") || App->Mode == TEXT("eject") || App->Mode == TEXT("drive"); }))
		+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)[SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().AutoWidth()[Say_(TEXT("stats"))] + SHorizontalBox::Slot().AutoWidth()[Say_(TEXT("game"))] + SHorizontalBox::Slot().AutoWidth()[Say_(TEXT("warn"), 15, TEXT("b3261e"))] + SHorizontalBox::Slot().AutoWidth()[Say_(TEXT("next"))]
			+ SHorizontalBox::Slot().AutoWidth()[Top(TEXT("race"), Key(TEXT("race")), [this, Fly] { return Fly() && !App->bJet; }, true)] + SHorizontalBox::Slot().AutoWidth()[Top(TEXT("fire"), Key(TEXT("fire")), [this, Fly] { return Fly() && !App->bJet; }, true)]
			+ SHorizontalBox::Slot().AutoWidth()[Top(TEXT("jet"), Key(TEXT("jet")), [this, Fly] { return Fly() && !App->bRacing && !App->bFiring; }, true)] + SHorizontalBox::Slot().AutoWidth()[Top(TEXT("eject"), Key(TEXT("fly.eject")), [this, Fly] { return Fly() && App->bJet; })]
			+ SHorizontalBox::Slot().AutoWidth()[Top(TEXT("exit"), Key(TEXT("fly.exit")), nullptr)]]
		+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center).Padding(0, 8)[SNew(SVerticalBox).Visibility(SeeAll([this, Fly] { return bNav && Fly(); }))
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)[SNew(SSkDraw).Size(FVector2D(52, 52)).Draw([this, Arrow](FSkPen& P) { P.Disc({ 26, 26 }, 25, Hex(INK)); P.Disc({ 26, 26 }, 23, Hex(TEXT("f7d83c"))); Arrow(P, { 26, 26 }, 1, NavA); })]
			+ SVerticalBox::Slot().AutoHeight().Padding(0, 6)[Say_(TEXT("dist"))]]);
	auto Hold = [&](const TCHAR* w, FText_ s, const TCHAR* Col, double Sz, double Px, FSee v) { return SNew(SBox).WidthOverride(Sz).HeightOverride(Sz).Visibility(See(v))[Shade(Btn(w, s, C(Col, 0.94), C(INK), Px, 0, Sz / 2, INK, nullptr, HAlign_Center, true, true), 3, Sz / 2)]; };
	const FSee Pad = [this] { return App->Mode == TEXT("fly") || App->Mode == TEXT("eject") || App->Mode == TEXT("drive"); };
	Slot(HAlign_Left, VAlign_Bottom, FMargin(26, 0, 0, 32), Hold(TEXT("left"), Lit(TEXT("◀")), HI, 60, 22, Pad));
	Slot(HAlign_Left, VAlign_Bottom, FMargin(158, 0, 0, 32), Hold(TEXT("right"), Lit(TEXT("▶")), HI, 60, 22, Pad));
	Slot(HAlign_Left, VAlign_Bottom, FMargin(92, 0, 0, 98), Hold(TEXT("up"), Lit(TEXT("▲")), HI, 60, 22, Pad));
	Slot(HAlign_Left, VAlign_Bottom, FMargin(92, 0, 0, 32), Hold(TEXT("down"), Lit(TEXT("▼")), HI, 60, 22, Pad));
	Slot(HAlign_Right, VAlign_Bottom, FMargin(0, 0, 34, 40), Hold(TEXT("boost"), Key(TEXT("fly.boost")), TEXT("f2c84b"), 96, 15, Fly));
	Slot(HAlign_Right, VAlign_Bottom, FMargin(0, 0, 34, 148), Hold(TEXT("drop"), Lit(TEXT("💧")), TEXT("a9d6f2"), 96, 34, [this, Fly] { return Fly() && App->bFiring; }));
	Slot(HAlign_Right, VAlign_Bottom, FMargin(0, 0, 34, 148), Hold(TEXT("shoot"), Lit(TEXT("🚀")), TEXT("ecc6a2"), 96, 34, [this, Fly] { return Fly() && App->bJet; }));
	Slot(HAlign_Center, VAlign_Bottom, FMargin(0, 0, 0, 26), Say_(TEXT("keys"), 13));
	Slot(HAlign_Left, VAlign_Top, FMargin(22, 76), SNew(SBox).Visibility(SeeAll([this, Fly] { return Fly() && App->bJet; }))[SNew(SSkDraw).Size(FVector2D(190, 190)).Draw([this](FSkPen& P) { Radar(P); })]);
	Slot(HAlign_Center, VAlign_Center, 0, SNew(SBox).MinDesiredWidth(320).Visibility(See([this, Fly] { return bResult && Fly(); }))[Card(SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)[Label(Key(TEXT("r.title")), 22, C(WINE), true)]
		+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center).Padding(0, 8)[Label([this] { return Txt.FindRef(TEXT("result")); }, 16, C(INDIGO))]
		+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)[SNew(SHorizontalBox) + SHorizontalBox::Slot().AutoWidth().Padding(4)[Btn(TEXT("again"), Key(TEXT("r.again")), C(WINE), C(HI), 15, Sm, 6, WINE)] + SHorizontalBox::Slot().AutoWidth().Padding(4)[Btn(TEXT("free"), Key(TEXT("r.free")), C(HI), C(INDIGO), 15, Sm, 6, INDIGO)]])]);

	// walking
	auto Wk = Is(TEXT("walk"));
	Slot(HAlign_Center, VAlign_Top, FMargin(0, 16), SNew(SVerticalBox).Visibility(See(Wk))
		+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)[SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().AutoWidth()[Say_(TEXT("who"))] + SHorizontalBox::Slot().AutoWidth()[Say_(TEXT("busdist"))]
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[SNew(SBox).Visibility(SeeAll([this] { return bBus; }))[SNew(SSkDraw).Size(FVector2D(28, 28)).Draw([this, Arrow](FSkPen& P) { Arrow(P, { 14, 14 }, 0.65, BusA); })]]
			+ SHorizontalBox::Slot().AutoWidth()[Top(TEXT("wview"), [this] { return Txt.FindRef(TEXT("wview")); }, nullptr)] + SHorizontalBox::Slot().AutoWidth()[Top(TEXT("wchar"), [this] { return Txt.FindRef(TEXT("wchar")); }, nullptr)]
			+ SHorizontalBox::Slot().AutoWidth()[Top(TEXT("wrun"), Lit(TEXT("🏃")), nullptr, true)] + SHorizontalBox::Slot().AutoWidth()[Top(TEXT("exit2"), Key(TEXT("fly.exit")), nullptr)]]
		+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center).Padding(0, 8)[SNew(SBox).WidthOverride(460).Visibility(SeeAll([this] { return bInfo; }))[Card(SNew(SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight()[Label([this] { return Txt.FindRef(TEXT("iname")); }, 17, C(WINE), true)]
			+ SVerticalBox::Slot().AutoHeight().Padding(0, 4)[Label([this] { return Txt.FindRef(TEXT("itext")); }, 14, C(INDIGO), false, false, 436)])]]);
	Slot(HAlign_Center, VAlign_Bottom, FMargin(0, 0, 0, 66), Btn(TEXT("act"), [this] { return Txt.FindRef(TEXT("act")); }, C(TEXT("f2c84b")), C(INK), 17, FMargin(16, 8), 9, INK, [this, Wk] { return Wk() && !Txt.FindRef(TEXT("act")).IsEmpty(); }, HAlign_Center, true));

	// top right: north, who made the map; closing the Macedonia view, its title
	Slot(HAlign_Right, VAlign_Top, FMargin(20), SNew(SHorizontalBox)
		+ SHorizontalBox::Slot().AutoWidth()[SNew(SBox).WidthOverride(46).HeightOverride(46).Visibility(See([this] { return App->Mode != TEXT("country"); }))[SNew(SOverlay)
			+ SOverlay::Slot()[Shade(Btn(TEXT("north"), Lit(TEXT("")), C(HI, 0.94), C(INK), 10, 0, 23, INK), 2, 23)]
			+ SOverlay::Slot()[SNew(SBox).Visibility(EVisibility::HitTestInvisible)[SNew(SSkDraw).Draw([this](FSkPen& P) { for (int32 s = -1; s <= 1; s += 2) { TArray<FVector2D> p; for (const FVector2D& v : { FVector2D(0, 15 * s), FVector2D(5, 0), FVector2D(-5, 0) }) p.Add(P.Size / 2 + Rot(v, Heading)); P.Fan(p, Hex(s < 0 ? TEXT("d8322a") : INK)); } })]]]]
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(10, 0, 4, 0)[Btn(TEXT("me"), [this] { return T(Devs()[Dev(City)].Key); }, C(INDIGO), C(HI), 14, FMargin(15, 9), 18, INDIGO, Is(TEXT("map")), HAlign_Center, true)]
		+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[Btn(TEXT("devs"), Lit(TEXT("▾")), C(INDIGO), C(HI), 22, FMargin(10, 1), 18, INDIGO, Is(TEXT("map")))]
		+ SHorizontalBox::Slot().AutoWidth()[SNew(SBox).WidthOverride(42).HeightOverride(42).Visibility(See(Is(TEXT("country"))))[Btn(TEXT("country-close"), Lit(TEXT("✕")), C(INDIGO), C(HI), 18, 0, 21, HI)]]);
	Slot(HAlign_Center, VAlign_Top, FMargin(0, 16), SNew(SBox).MinDesiredWidth(220).Visibility(SeeAll(Is(TEXT("country"))))[Card(SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)[Label(Key(TEXT("country.title")), 22, C(INDIGO), true)] + SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)[Label(Key(TEXT("country.hint")), 14, C(WINE))])]);
	Slot(HAlign_Right, VAlign_Bottom, FMargin(10), SNew(SBorder).BorderImage(Brush(HI, HI, 6, 0)).BorderBackgroundColor(FLinearColor(1, 1, 1, 0.85)).Padding(FMargin(8, 2)).Visibility(EVisibility::HitTestInvisible)[Label(Key(TEXT("attr")), 11, C(INDIGO))]);

	// the menus
	for (const auto& b : Boxes)
	{
		const FString n = b.Key; const TSharedPtr<SWidget> w = b.Value; const bool bLow = n != TEXT("city") && n != TEXT("devs");
		TSharedRef<SBox> B = SNew(SBox).Visibility(See([this, n] { return Menu == n; }))[w.ToSharedRef()];
		if (bLow) Root->AddSlot().HAlign(HAlign_Left).VAlign(VAlign_Bottom).Padding(TAttribute<FMargin>::CreateLambda([this, n, w]
		{
			const TSharedPtr<SWidget> a = Anchors.FindRef(n == TEXT("gfx") || n == TEXT("ctl") ? TEXT("tools") : n); const FGeometry& R = Root->GetTickSpaceGeometry();
			const double x = a ? R.AbsoluteToLocal(a->GetTickSpaceGeometry().GetAbsolutePosition()).X : 18;
			return FMargin(FMath::Clamp(x, 8.0, FMath::Max(8.0, R.GetLocalSize().X - w->GetDesiredSize().X - 12.0)), 0, 0, 82);
		}))[B];
		else Slot(n == TEXT("city") ? HAlign_Left : HAlign_Right, VAlign_Top, n == TEXT("city") ? FMargin(20, 88) : FMargin(20, 76), B);
	}
	Slot(HAlign_Center, VAlign_Center, FMargin(20), SNew(SBox).WidthOverride(780).MaxDesiredHeight(680).Visibility(See([this] { return bHelp; }))[Help()]);

	// loading
	const TSharedRef<SWidget> Ld = SNew(SBorder).BorderImage(FCoreStyle::Get().GetBrush("WhiteBrush")).BorderBackgroundColor(Hex(TEXT("f2e8d8"))).HAlign(HAlign_Center).VAlign(VAlign_Center)
		.Visibility_Lambda([this] { return bLoader || Fade > 0 ? EVisibility::Visible : EVisibility::Collapsed; })
		[SNew(SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)[SNew(SHorizontalBox) + SHorizontalBox::Slot().AutoWidth().Padding(0, 0, 14, 0)[Tag([this] { return CityOf(City, TEXT("code")); }, 22)] + SHorizontalBox::Slot().AutoWidth()[Label([this] { return CityOf(City, TEXT("name")); }, 34, C(INK), true)]]
			+ SVerticalBox::Slot().AutoHeight().Padding(0, 18)[SNew(SSkDraw).Size(FVector2D(360, 18)).Draw([this](FSkPen& P) { P.Box(Brush(HI, INK, 8, 2), FVector2D(0), P.Size); P.Box(Brush(TEXT("e8703a"), INK, 8, 2), FVector2D(0), FVector2D(FMath::Max(18.0, P.Size.X * LoadF), P.Size.Y)); })]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)[Label([this] { const FString s = Txt.FindRef(TEXT("load")); return !s.IsEmpty() ? s : T(LoadF < 0.1 ? TEXT("stage.terrain") : LoadF < 0.6 ? TEXT("stage.buildings") : TEXT("stage.trees")); }, 15, C(INK))]];
	Slot(HAlign_Fill, VAlign_Fill, 0, Ld);
	Boxes.Add(TEXT("*loader"), Ld);
	if (GEngine && GEngine->GameViewport) GEngine->GameViewport->AddViewportWidgetContent(Root.ToSharedRef(), 10);
}
void FSkUi::End() { if (Root && GEngine && GEngine->GameViewport) GEngine->GameViewport->RemoveViewportWidgetContent(Root.ToSharedRef()); Root.Reset(); }

TSharedRef<SWidget> FSkUi::Help()
{
	TSharedRef<SVerticalBox> V = SNew(SVerticalBox);
	auto Add = [&](TSharedRef<SWidget> w, double Top = 6, EHorizontalAlignment h = HAlign_Fill) { V->AddSlot().AutoHeight().Padding(4, Top, 14, 0).HAlign(h)[w]; };
	auto Per = [this](const TCHAR* k) { const FString s = k; return [this, s] { return T(City == TEXT("skopje") ? s : s + TEXT(".") + City); }; };
	Add(Label([this] { return CityOf(City, TEXT("code")) + TEXT(" ") + CityOf(City, TEXT("name")); }, 26, C(INDIGO), true), 4, HAlign_Center);
	Add(Label([] { return T(TEXT("help.tagline")); }, 14, C(INDIGO)), 0, HAlign_Center);
	Add(Label(Per(TEXT("help.lead")), 15, C(INDIGO), false, false, 720), 12);
	struct FSec { const TCHAR* h; TArray<TPair<const TCHAR*, const TCHAR*>> r; };
#define R2(a, b) { TEXT(a), TEXT(b) }
	const TArray<FSec> Secs = {
		{ TEXT("h.controls"), { R2("c.left", "c.pan"), R2("c.right", "c.orbit"), R2("c.wheel", "c.zoomCursor"), R2("=[Esc]", "c.esc") } },
		{ TEXT("h.keyboard"), { R2("k.wasd", "c.pan"), R2("=[Q] [E]", "k.qe"), R2("=[F] [R]", "k.rf"), R2("=[C] [V]", "k.cv"), R2("k.zoomKeys", "k.zoom"), R2("=[Q] [E] · [F] [R]", "k.stunt"), R2("=[E] [V] [C]", "k.walkD") } },
		{ TEXT("h.pad"), { R2("p.lstick", "p.lstickD"), R2("p.rstick", "p.rstickD"), R2("=[LT] / [RT]", "p.lt"), R2("=[LB] / [RB]", "p.lb"), R2("=[Y]", "p.y"), R2("p.aOrRt", "p.a"), R2("=[B]", "p.b"), R2("=[X]", "p.x"), R2("=[Start]", "p.start"), R2("=[Y] · [LT]", "p.fire"), R2("p.walk", "p.walkD"), R2("p.bus", "p.busD") } },
		{ TEXT("h.buttons"), { R2("b.places", "b.placesD"), R2("v.overview", "b.overviewD"), R2("bar.fly", "b.planeD"), R2("bar.bus", "b.busD"), R2("bar.walk", "b.walkD"), R2("b.times", "b.timesD"), R2("b.weather", "b.weatherD"), R2("b.season", "b.seasonD"), R2("bar.live", "b.liveD"), R2("bar.names", "b.namesD"), R2("bar.ink", "b.inkD"), R2("b.quality", "b.qualityD"), R2("bar.sound", "b.soundD"), R2("bar.traffic", "b.trafficD"), R2("b.lang", "b.langD") } },
		{ TEXT("h.fly"), { R2("f.lr", "f.lrD"), R2("f.ud", "f.udD"), R2("f.boost", "f.boostD"), R2("f.slow", "f.slowD"), R2("f.jet", "f.jetD"), R2("f.rockets", "f.rocketsD"), R2("f.eject", "f.ejectD"), R2("f.esc", "f.escD") } } };
#undef R2
	for (const FSec& s : Secs)
	{
		const FString h = s.h; Add(Label([h] { return T(h); }, 18, C(WINE), true), 16);
		for (const auto& r : s.r)
		{
			const FString a = r.Key, b = r.Value;
			Add(SNew(SHorizontalBox) + SHorizontalBox::Slot().AutoWidth()[SNew(SBox).WidthOverride(230)[Label([a] { return a[0] == '=' ? a.Mid(1) : T(a); }, 14, C(INDIGO), true, false, 220)]]
				+ SHorizontalBox::Slot().FillWidth(1)[Label([this, b] { return T(b == TEXT("f.udD") && On(TEXT("invertPlane")) ? FString(TEXT("f.udD.inv")) : b); }, 14, C(INDIGO), false, false, 480)], 4);
		}
	}
	Add(Label(Per(TEXT("f.race")), 14, C(INDIGO), false, false, 720), 14); Add(Label(Per(TEXT("f.fire")), 14, C(INDIGO), false, false, 720), 8);
	Add(Label([] { return T(TEXT("f.auto")); }, 14, C(INDIGO), false, false, 720), 8);
	Add(Label([] { return T(TEXT("h.style")); }, 18, C(WINE), true), 16);
	Add(Label([] { return T(TEXT("s.intro")); }, 14, C(INDIGO), false, false, 720)); Add(Label([] { return T(TEXT("s.heights")); }, 14, C(INDIGO), false, false, 720), 8);
	Add(Label([] { return T(TEXT("help.foot")) + TEXT(" · Unreal Engine"); }, 13, C(INDIGO)), 14);
	return Card(SNew(SVerticalBox) + SVerticalBox::Slot().FillHeight(1)[SNew(SScrollBox) + SScrollBox::Slot()[V]]
		+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center).Padding(0, 6, 0, 0)[Btn(TEXT("help-close"), [] { return FString(TEXT("✕")); }, C(INDIGO), C(HI), 14, FMargin(16, 6), 6, INDIGO)]);
}

// ---------------------------------------------------------------- state
void FSkUi::SetCity(const FString& Id)
{
	City = Id; Alpha.Reset();
	if (!Views) return;
	Views->ClearChildren();
	const TArray<TSharedPtr<FJsonValue>>* L; const FJ Cj = Sk::Obj(Sk::Obj(Sk::App(), TEXT("cities")), *Id);
	if (Cj && Cj->TryGetArrayField(TEXT("views"), L)) for (const TSharedPtr<FJsonValue>& v : *L)
	{
		const FString k = v->AsString(); if (k == TEXT("overview")) continue; // its own button is on the bar
		Views->AddSlot().AutoHeight().Padding(0, 2)[Btn(TEXT("view:") + k, [k] { return T(TEXT("v.") + k); }, C(HI), C(INDIGO), 13, FMargin(12, 6), 6, INDIGO, nullptr, HAlign_Left)];
	}
}
void FSkUi::Toggle(const FString& M) { Menu = Menu == M ? FString() : M; Wake = 5; }
void FSkUi::Loading(double f)
{
	if (f >= 1) { if (bLoader) { bLoader = false; Fade = 1; } return; }
	if (!bLoader) Fade = 0;
	bLoader = true; LoadF = f;
}
void FSkUi::Tick(double Dt)
{
	Clock += Dt; Wake -= Dt; if (Fade > 0) Fade -= Dt * 2;
	if (const TSharedPtr<SWidget> L = Boxes.FindRef(TEXT("*loader"))) L->SetRenderOpacity(bLoader ? 1 : FMath::Clamp(Fade, 0.0, 1.0));
	if (Bar && App->Mode == TEXT("map") && FSlateApplication::IsInitialized())
	{
		const FSlateRect r = Bar->GetTickSpaceGeometry().GetLayoutBoundingRect(); const FVector2D m = FSlateApplication::Get().GetCursorPos();
		if (!Menu.IsEmpty() || (m.X > r.Left - 30 && m.X < r.Right + 30 && m.Y > r.Top - 30 && m.Y < r.Bottom + 30)) Wake = FMath::Max(Wake, 1.5);
	}
}

// ---------------------------------------------------------------- names on the map
void FSkUi::Labels(FSkPen& P)
{
	const TArray<TSharedPtr<FJsonValue>>* L;
	if (!bLabels || !App->Map || !App->Map->bLoaded || !App->Map->Bake->Index->TryGetArrayField(TEXT("labels"), L)) return;
	Alpha.SetNumZeroed(L->Num()); const double Dt = FApp::GetDeltaTime();
	static const FSlateFontInfo Fl = Font(13, true), Fr = Font(15, true, 2, FLinearColor(1, 1, 1, 0.7)), Fd = Font(17, true, 2, Hex(INK));
	for (int32 i = 0; i < L->Num(); i++)
	{
		const FJ o = (*L)[i]->AsObject(); const FString Kind = Sk::Str(o, TEXT("kind")); const bool bD = Kind == TEXT("district"), bL = Kind == TEXT("landmark"); FVector2D f;
		const bool b = (bD ? LabelDist > 2200 : LabelDist < 5200) && App->Project(Sk::V3(o, TEXT("p")), f) && f.X > -0.05 && f.Y > -0.05 && f.X < 1.05 && f.Y < 1.05;
		Alpha[i] = FMath::Clamp(Alpha[i] + (b ? 4 : -4) * Dt, 0.0, 1.0);
		if (Alpha[i] <= 0 || !b) continue;
		FString s = Sk::Str(o, TEXT("name")); if (!bL && Kind != TEXT("river")) s = FText::FromString(s).ToUpper().ToString();
		const FSlateFontInfo& F = bL ? Fl : Kind == TEXT("river") ? Fr : Fd; const FVector2D z = FSkPen::Measure(s, F), c = f * P.Size;
		const double A0 = P.A; P.A *= Alpha[i];
		if (bL)
		{
			const FVector2D q = z + FVector2D(18, 7), p(FMath::RoundToDouble(c.X - q.X / 2), FMath::RoundToDouble(c.Y - q.Y - 8)); const double x = p.X + q.X / 2, y = p.Y + q.Y - 1.5;
			P.Box(Brush(HI, INK, 8), p, q); P.Fan({ { x - 6, y }, { x + 6, y }, { x, y + 8 } }, Hex(HI)); P.Line({ { x - 6, y + 1 }, { x, y + 8 }, { x + 6, y + 1 } }, Hex(INK), 1.5);
			P.Text(s, p + FVector2D(9, 3.5), F, Hex(INK));
		}
		else P.Text(s, FVector2D(FMath::RoundToDouble(c.X - z.X / 2), FMath::RoundToDouble(c.Y - z.Y)), F, Hex(Kind == TEXT("river") ? TEXT("2f6f8a") : HI));
		P.A = A0;
	}
}

// ---------------------------------------------------------------- the Macedonia view's badges
void FSkUi::Tags(FSkPen& P) const
{
	TagRects.Reset(); TagSpace = P.Size;
	const TArray<FSkZone>& Z = FSkCountry::Zones(); const FSkCountryView& V = App->Country;
	static const FSlateFontInfo F = Font(14, true), B = BadgeFont(10);
	struct FE { FVector2D c; int32 i; }; TArray<FE> E;
	for (int32 i = 0; i < V.Tags.Num(); i++) { FVector2D f; if (App->Project(V.Tags[i], f) && f.X > -0.02 && f.Y > -0.02 && f.X < 1.02 && f.Y < 1.02) E.Add({ f * P.Size, i }); }
	E.Sort([](const FE& a, const FE& b) { return a.c.Y < b.c.Y; });
	for (const FE& e : E)
	{
		const FVector2D a = FSkPen::Measure(CityOf(Z[e.i].City, TEXT("code")), B) + FVector2D(9, 3), n = FSkPen::Measure(Z[e.i].Name, F), s(a.X + n.X + 19, FMath::Max(a.Y, n.Y) + 8);
		FBox2D r(e.c - s / 2, e.c + s / 2);
		for (int32 k = 0; k < 6; k++) { const FTag* h = TagRects.FindByPredicate([&](const FTag& t) { return t.r.Intersect(r); }); if (!h) break; r = r.ShiftBy(FVector2D(0, h->r.Max.Y + 2 - r.Min.Y)); }
		TagRects.Add({ r, e.i });
	}
	FSkUi* Me = const_cast<FSkUi*>(this);
	for (int32 q = 0; q < 2; q++) for (const FTag& t : TagRects) // the one pointed at on top
	{
		const bool bH = t.i == V.Hover; if (bH != (q == 1)) continue;
		const double A0 = P.A; if (!FSkCountry::Baked(Z[t.i].City)) P.A *= 0.55;
		const FString Cd = CityOf(Z[t.i].City, TEXT("code")); const FVector2D p = t.r.Min, s = t.r.GetSize(), a = FSkPen::Measure(Cd, B) + FVector2D(9, 3), n = FSkPen::Measure(Z[t.i].Name, F);
		P.Box(Me->Brush(INK, INK, 9, 0), p + FVector2D(2), s, FLinearColor(1, 1, 1, 0.35)); P.Box(Me->Brush(bH ? TEXT("ffffff") : LINEN, INDIGO, 9), p, s);
		const FVector2D c(p.X + 6, p.Y + (s.Y - a.Y) / 2); P.Box(Me->Brush(TEXT("e8703a"), INK, 4), c, a); P.Text(Cd, c + FVector2D(4.5, 1.5), B, Hex(HI));
		P.Text(Z[t.i].Name, FVector2D(c.X + a.X + 7, p.Y + (s.Y - n.Y) / 2), F, Hex(INDIGO)); P.A = A0;
	}
}
int32 FSkUi::TagAt(const FVector2D& Fr) const { for (const FTag& t : TagRects) if (t.r.IsInside(Fr * TagSpace)) return t.i; return -1; }

// ---------------------------------------------------------------- the F-15's radar: Macedonia round the plane, its heading up
static void Clip(TArray<FVector2D>& P, const FVector2D& m, double r) // a convex piece to the round face
{
	for (int32 k = 0; k < 32 && P.Num(); k++)
	{
		const FVector2D n(FMath::Cos(k * PI / 16), FMath::Sin(k * PI / 16)); TArray<FVector2D> o;
		for (int32 i = 0; i < P.Num(); i++)
		{
			const FVector2D a = P[i], b = P[(i + 1) % P.Num()]; const double da = ((a - m) | n) - r, db = ((b - m) | n) - r;
			if (da <= 0) o.Add(a);
			if ((da < 0 && db > 0) || (da > 0 && db < 0)) o.Add(a + (b - a) * (da / (da - db)));
		}
		P = MoveTemp(o);
	}
}
void FSkUi::Radar(FSkPen& P) const
{
	struct FRing { FString City, Name; TArray<FVector2D> P, Tri; FVector2D At; }; static TArray<FRing> Rs;
	const FSkCountry& c = FSkCountry::Get(); if (!c.nx || !App->Map || !App->Flight) return;
	if (!Rs.Num()) for (const FSkZone& z : FSkCountry::Zones())
	{
		FRing r; r.City = z.City; r.Name = z.Name; r.At = c.Grid(z.At); for (const FVector2D& q : z.Ring) r.P.Add(c.Grid(q));
		FGeomTools2D::TriangulatePoly(r.Tri, r.P); if (r.P.Num()) { const FVector2D f = r.P[0]; r.P.Add(f); } Rs.Add(r);
	}
	const double D = P.Size.X, R = D / 2 - 1, k = D / (54000 / c.cell), Yaw = App->Flight->Yaw, Pulse = 0.5 + 0.5 * FMath::Sin(Clock * 6); const FVector2D m = P.Size / 2, At = c.Grid(FSkCountry::LonLat(App->Map->Id, App->Flight->Pos.X, App->Flight->Pos.Z));
	auto To = [&](const FVector2D& q) { return m + Rot((q - At) * k, -Yaw); };
	P.Disc(m, R, Hex(TEXT("3a3e48")));
	P.Pic(Sk::Picture(TEXT("radar.png")), m, R, [&](const FVector2D& q) { return (At + Rot(q - m, Yaw) / k) / FVector2D(c.nx, c.nz); });
	auto Path = [&](const TArray<FVector2D>& L, const FLinearColor& Cl, double w, double Dash = 0) // inside the face only
	{
		TArray<FVector2D> o; double Run = 0;
		for (int32 i = 0; i + 1 < L.Num(); i++)
		{
			FVector2D a = L[i], b = L[i + 1]; const FVector2D d = b - a, e = a - m; const double A2 = d | d, B2 = e | d, Q = B2 * B2 - A2 * ((e | e) - R * R);
			if (A2 < 1e-9 || Q <= 0) { P.Line(o, Cl, w); o.Reset(); continue; }
			const double t0 = FMath::Max(0.0, (-B2 - FMath::Sqrt(Q)) / A2), t1 = FMath::Min(1.0, (-B2 + FMath::Sqrt(Q)) / A2);
			if (t0 >= t1) { P.Line(o, Cl, w); o.Reset(); continue; }
			b = a + d * t1; a += d * t0;
			if (Dash > 0) { const FVector2D u = (b - a).GetSafeNormal(); for (double s = 0, l = (b - a).Size(); s < l; s += 2 * Dash) { const int32 l0 = P.L; P.Line({ a + u * s, a + u * FMath::Min(l, s + Dash) }, Cl, w); P.L = l0; } continue; }
			if (!o.Num() || t0 > 0) { P.Line(o, Cl, w); o = { a }; }
			o.Add(b);
		}
		P.Line(o, Cl, w); if (Dash > 0) P.L++;
	};
	auto Fill = [&](const FRing& r, const FLinearColor& Cl) { for (int32 i = 0; i + 2 < r.Tri.Num(); i += 3) { TArray<FVector2D> t = { To(r.Tri[i]), To(r.Tri[i + 1]), To(r.Tri[i + 2]) }; Clip(t, m, R); const int32 l0 = P.L; P.Fan(t, Cl); P.L = l0; } P.L++; };
	const FLinearColor Gr = FLinearColor::FromSRGBColor(FColor(64, 190, 90)), Bl = FLinearColor::FromSRGBColor(FColor(70, 170, 255)), In = Hex(INDIGO);
	for (const FRing& r : Rs)
	{
		TArray<FVector2D> L; double Near = 1e9; for (const FVector2D& q : r.P) { L.Add(To(q)); Near = FMath::Min(Near, (L.Last() - m).Size()); }
		if (Near > D * 2) continue;
		const FString s = App->Hop.State(r.City);
		if (s == TEXT("current")) Path(L, In, 4);
		else if (s == TEXT("ready")) { Fill(r, Al(Gr, 0.38)); Path(L, Gr, 3); }
		else if (s == TEXT("downloading"))
		{
			Fill(r, Al(Bl, 0.16 + 0.06 * Pulse)); Path(L, Al(Bl, 0.5), 2);
			double Ln = 0; for (int32 i = 0; i + 1 < L.Num(); i++) Ln += FVector2D::Distance(L[i], L[i + 1]);
			Ln *= FMath::Max(0.03, App->Hop.Progress(r.City)); TArray<FVector2D> q = { L[0] };
			for (int32 i = 0; i + 1 < L.Num() && Ln > 0; i++) { const double e = FVector2D::Distance(L[i], L[i + 1]); q.Add(FMath::Lerp(L[i], L[i + 1], e > 0 ? FMath::Min(1.0, Ln / e) : 1)); Ln -= e; }
			Path(q, Bl, 4.5); if ((q.Last() - m).Size() < R - 5) P.Disc(q.Last(), 4 + 1.5 * Pulse, Hex(TEXT("eaf6ff")));
		}
		else if (s == TEXT("waiting")) Path(L, Al(Bl, 0.9), 2, 4);
		else Path(L, Al(In, 0.6), 1.4);
	}
	static const FSlateFontInfo Fn = Font(11, true, 1, Al(Hex(TEXT("f4ede0")), 0.9)), Fb = Font(11, true, 1, Al(Hex(TEXT("0a1f3d")), 0.9)), Ft = Font(13, true);
	for (const FRing& r : Rs)
	{
		const FString s = App->Hop.State(r.City); FString t = r.Name;
		if (s == TEXT("ready")) t += TEXT(" ✓"); else if (s == TEXT("downloading")) t += FString::Printf(TEXT(" ↓%d%%"), (int32)(App->Hop.Progress(r.City) * 100));
		const bool bDn = s == TEXT("downloading"); const FVector2D z = FSkPen::Measure(t, bDn ? Fb : Fn), p = To(r.At);
		if ((p - m).Size() + z.X / 2 > R - 2) continue; // only names that fit on the face
		P.Text(t, p - z / 2, bDn ? Fb : Fn, Hex(s == TEXT("ready") ? TEXT("1d5a2a") : bDn ? TEXT("8fd0ff") : INDIGO));
	}
	P.Line(Round(m, D / 4, 48, true), Al(In, 0.35), 1); P.Line(Round(m, R, 72, true), Hex(INK), 3);
	static const FVector2D Jet[16] = { { 0, -11 }, { 2, -4 }, { 9, 2 }, { 9, 4 }, { 2, 2 }, { 2, 6 }, { 5, 9 }, { 5, 10 }, { 0, 9 }, { -5, 10 }, { -5, 9 }, { -2, 6 }, { -2, 2 }, { -9, 4 }, { -9, 2 }, { -2, -4 } };
	TArray<FVector2D> j = { m }; for (const FVector2D& v : Jet) j.Add(m + v); j.Add(m + Jet[0]); P.Fan(j, Hex(TEXT("d8322a"))); j.RemoveAt(0); P.Line(j, Hex(TEXT("fff8ec")), 1.2);
	const FVector2D n = m + Rot(FVector2D(0, -R + 11), -Yaw); P.Text(TEXT("N"), n - FSkPen::Measure(TEXT("N"), Ft) / 2, Ft, Hex(WINE));
}
