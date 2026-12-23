#include "AnatomiaController.h"
#include "AnatomiaCanvas.h"
#include "AnatomiaShared.h"

#include "Engine/GameViewportClient.h"
#include "Engine/World.h"
#include "Framework/Application/SlateApplication.h"
#include "Styling/CoreStyle.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Input/SEditableTextBox.h"
#include "Widgets/Input/SSlider.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SScrollBox.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SOverlay.h"
#include "Widgets/Text/STextBlock.h"
#include "Widgets/Views/SListView.h"
#include "Widgets/Views/STableRow.h"

using namespace AnatomiaUtil;

void AAnatomiaController::BuildInterface()
{
	UGameViewportClient* Viewport = GetWorld()->GetGameViewport();
	if (!Viewport) return;

	const FSlateBrush* White = FCoreStyle::Get().GetBrush("WhiteBrush");
	const FLinearColor Panel(0.010f, 0.013f, 0.017f, 0.93f);
	const FSlateFontInfo Small = FCoreStyle::GetDefaultFontStyle("Regular", 10);
	const FSlateFontInfo Heading = FCoreStyle::GetDefaultFontStyle("Bold", 11);
	const FSlateFontInfo Title = FCoreStyle::GetDefaultFontStyle("Bold", 16);
	const FLinearColor Accent(0.05f, 0.65f, 0.80f);

	auto Button = [Small](TFunction<FString()> Label, TFunction<void()> Action)
	{
		return SNew(SButton)
			.IsFocusable(false)
			.ContentPadding(FMargin(4.f, 3.f))
			.OnClicked_Lambda([Action]() { Action(); return FReply::Handled(); })
			[ SNew(STextBlock).Font(Small).Text_Lambda([Label]() { return FText::FromString(Label()); }) ];
	};
	auto Fixed = [&Button](const TCHAR* Label, TFunction<void()> Action)
	{
		const FString Caption(Label);
		return Button([Caption]() { return Caption; }, Action);
	};
	auto Head = [Heading, Accent](const TCHAR* Label)
	{
		return SNew(STextBlock).Font(Heading).ColorAndOpacity(FSlateColor(Accent)).Text(FText::FromString(Label));
	};
	auto Note = [Small](const TCHAR* Label)
	{
		return SNew(STextBlock).Font(Small).AutoWrapText(true).Text(FText::FromString(Label));
	};
	auto Pair = [](TSharedRef<SWidget> A, TSharedRef<SWidget> B)
	{
		return SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().FillWidth(1.f).Padding(0, 1, 1, 1)[ A ]
			+ SHorizontalBox::Slot().FillWidth(1.f).Padding(1, 1, 0, 1)[ B ];
	};

	TSharedRef<SWidget> Left = SNew(SBorder).BorderImage(White).BorderBackgroundColor(Panel).Padding(10)
	[
		SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 8)
		[ SNew(STextBlock).Font(Title).Text(FText::FromString(TEXT("ANATOMIA MD"))) ]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 6)
		[
			SNew(SEditableTextBox)
			.HintText(FText::FromString(TEXT("Rechercher : cœur, foie, femur...")))
			.OnTextChanged_Lambda([this](const FText& Value) { Filter(Value.ToString()); })
		]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 6)
		[
			Pair(Fixed(TEXT("Composants"), [this]() { ShowComponents(); }),
				Fixed(TEXT("Toute la liste"), [this]() { Filter(SearchText); }))
		]
		+ SVerticalBox::Slot().FillHeight(1.f)
		[
			SAssignNew(List, SListView<TSharedPtr<int32>>)
			.ListItemsSource(&Results)
			.SelectionMode(ESelectionMode::Single)
			.OnGenerateRow_Lambda([this, Small](TSharedPtr<int32> Item, const TSharedRef<STableViewBase>& Table) -> TSharedRef<ITableRow>
			{
				return SNew(STableRow<TSharedPtr<int32>>, Table)
					[ SNew(STextBlock).Font(Small).Text(FText::FromString(Wide(Concepts[*Item].name))) ];
			})
			.OnSelectionChanged_Lambda([this](TSharedPtr<int32> Item, ESelectInfo::Type Info)
			{
				if (Item.IsValid() && Info != ESelectInfo::Direct) SelectConcept(*Item);
			})
		]
	];

	TSharedRef<SScrollBox> Tools = SNew(SScrollBox);
	auto Add = [&Tools](TSharedRef<SWidget> Widget, float Top = 0.f)
	{
		Tools->AddSlot().Padding(0, Top, 6, 0)[ Widget ];
	};
	auto Slider = [this](float AAnatomiaController::* Member)
	{
		return SNew(SSlider)
			.IsFocusable(false)
			.Value_Lambda([this, Member]() { return this->*Member; })
			.OnValueChanged_Lambda([this, Member](float Value) { this->*Member = Value; Apply(); });
	};

	Add(Head(TEXT("SÉLECTION")));
	Add(Pair(Fixed(TEXT("Isoler (I)"), [this]() { Isolate(); }), Fixed(TEXT("Masquer (H)"), [this]() { HideSelection(); })));
	Add(Pair(Fixed(TEXT("Niveau supérieur"), [this]() { SelectBroader(); }), Fixed(TEXT("Recadrer (F)"), [this]() { Frame(); })));
	Add(Button([this]() { return FString(bGhostOthers ? TEXT("Contexte translucide : oui") : TEXT("Contexte translucide : non")); },
		[this]() { bGhostOthers = !bGhostOthers; Apply(); }));
	Add(Pair(Fixed(TEXT("Annuler"), [this]() { Atlas.Undo(); Apply(); }), Fixed(TEXT("Rétablir"), [this]() { Atlas.Redo(); Apply(); })));
	Add(Fixed(TEXT("Tout réinitialiser"), [this]() { ResetAll(); }));

	Add(Head(TEXT("COUCHES (cliquer pour changer)")), 12);
	for (int32 i = 0; i < LayerCount; ++i)
	{
		Add(Button([this, i]()
			{
				static const TCHAR* States[] = { TEXT("visible"), TEXT("translucide"), TEXT("masqué") };
				return FString::Printf(TEXT("%s (%d) : %s"), LayerName(i), LayerSize[i], States[LayerState[i]]);
			},
			[this, i]() { CycleLayer(i); }));
	}

	Add(Head(TEXT("COUPE (géométrique, non radiologique)")), 12);
	auto Plane = [this](int32 Axis) { ClipAxis = ClipAxis == Axis ? 0 : Axis; Apply(); };
	Add(Pair(Fixed(TEXT("Axiale"), [Plane]() { Plane(1); }), Fixed(TEXT("Coronale"), [Plane]() { Plane(2); })));
	Add(Pair(Fixed(TEXT("Sagittale"), [Plane]() { Plane(3); }), Fixed(TEXT("Inverser"), [this]() { bClipFlip = !bClipFlip; Apply(); })));
	Add(Pair(Fixed(TEXT("Sans coupe"), [this]() { ClipAxis = 0; Apply(); }),
		Button([this]() { return FString(bSectionFill ? TEXT("Section : remplie") : TEXT("Section : creuse")); },
			[this]() { bSectionFill = !bSectionFill; Apply(); })));
	Add(Note(TEXT("Position du plan")), 4);
	Add(Slider(&AAnatomiaController::ClipPosition));
	Add(Note(TEXT("Inclinaison (coupe oblique)")), 4);
	Add(Slider(&AAnatomiaController::ClipTilt));
	Add(Head(TEXT("VUE ÉCLATÉE (schématique)")), 12);
	Add(SNew(SSlider)
		.IsFocusable(false)
		.Value_Lambda([this]() { return Explode; })
		.OnValueChanged_Lambda([this](float Value) { SetExplode(Value); }));
	Add(Note(TEXT("Isolez un organe pour séparer ses pièces ; corps entier : une colonne par couche.")), 2);

	Add(Head(TEXT("MESURE ET REPÈRES")), 12);
	Add(Pair(
		Button([this]() { return FString(ClickMode == EAnatomiaClick::Measure ? TEXT("Mesurer : actif") : TEXT("Mesurer (M)")); },
			[this]() { SetClickMode(EAnatomiaClick::Measure); }),
		Button([this]() { return FString(ClickMode == EAnatomiaClick::Marker ? TEXT("Repère : actif") : TEXT("Poser un repère")); },
			[this]() { SetClickMode(EAnatomiaClick::Marker); })));
	Add(SNew(SEditableTextBox)
		.HintText(FText::FromString(TEXT("Note du prochain repère (sans donnée patient)")))
		.OnTextChanged_Lambda([this](const FText& Value) { NoteText = Value.ToString(); }), 2);
	Add(Fixed(TEXT("Effacer tous les repères"), [this]() { ClearMarkers(); }), 2);

	Add(Head(TEXT("VUES ENREGISTRÉES")), 12);
	for (int32 Slot = 1; Slot <= 3; ++Slot)
	{
		const FString Store = FString::Printf(TEXT("Enregistrer %d"), Slot);
		const FString Recall = FString::Printf(TEXT("Rappeler %d"), Slot);
		Add(Pair(Button([Store]() { return Store; }, [this, Slot]() { SaveView(Slot); }),
			Button([Recall]() { return Recall; }, [this, Slot]() { LoadView(Slot); })));
	}

	Add(Head(TEXT("CAMÉRA")), 12);
	Add(Pair(Fixed(TEXT("Face"), [this]() { SetView(-90.f, 0.f); }), Fixed(TEXT("Dos"), [this]() { SetView(90.f, 0.f); })));
	Add(Pair(Fixed(TEXT("Profil droit"), [this]() { SetView(0.f, 0.f); }), Fixed(TEXT("Profil gauche"), [this]() { SetView(180.f, 0.f); })));
	Add(Pair(Fixed(TEXT("Dessus"), [this]() { SetView(-90.f, -89.f); }),
		Button([this]() { return FString(bTurntable ? TEXT("Rotation auto : oui") : TEXT("Rotation auto : non")); },
			[this]() { bTurntable = !bTurntable; })));
	Add(Pair(Fixed(TEXT("Capture PNG"), [this]() { ConsoleCommand(TEXT("HighResShot 2")); Announce(TEXT("Capture dans Saved\\Screenshots")); }),
		Fixed(TEXT("Présentation (P)"), [this]() { bPanels = false; Announce(TEXT("P : réafficher les panneaux")); })));

	Add(Head(TEXT("AFFICHAGE")), 12);
	Add(Button([this]() { return FString(bNaturalColors ? TEXT("Couleurs : naturelles approximatives") : TEXT("Couleurs : pédagogiques")); },
		[this]() { bNaturalColors = !bNaturalColors; Apply(); }));
	Add(Button([this]()
		{
			static const TCHAR* Names[] = { TEXT("neutre"), TEXT("studio"), TEXT("rasant") };
			return FString::Printf(TEXT("Éclairage : %s"), Names[Lighting]);
		},
		[this]() { CycleLighting(); }), 2);
	Add(Button([this]()
		{
			static const TCHAR* Names[] = { TEXT("Économie"), TEXT("Performance"), TEXT("Équilibré"), TEXT("Haute qualité"), TEXT("Ultra") };
			return FString::Printf(TEXT("Profil graphique : %s"), Quality < 0 ? TEXT("par défaut") : Names[Quality]);
		},
		[this]() { CycleQuality(); }), 2);

	Add(Head(TEXT("EXERCICE : LOCALISER")), 12);
	Add(Pair(Fixed(TEXT("Nouvelle question"), [this]() { StartQuiz(); }), Fixed(TEXT("Arrêter"), [this]() { StopQuiz(); })));
	Add(SNew(STextBlock).Font(Small).AutoWrapText(true)
		.Text_Lambda([this]() { return FText::FromString(QuizMessage); }), 4);

	Add(Note(TEXT("BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International. Couleurs, grain et sections illustratifs.")), 12);

	TSharedRef<SWidget> Right = SNew(SBorder).BorderImage(White).BorderBackgroundColor(Panel).Padding(10)
	[
		SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 10)
		[
			SNew(SBox).MaxDesiredHeight(240.f)
			[
				SNew(SScrollBox)
				+ SScrollBox::Slot()
				[
					SNew(STextBlock).Font(Small).AutoWrapText(true).Text_Lambda([this]()
					{
						return FText::FromString(Card.IsEmpty() || bQuizWaiting
							? FString(TEXT("Glisser : tourner. Clic droit ou Maj : déplacer. Molette : zoom.\nClic : sélectionner. Double clic : isoler. Ctrl + clic : ajouter.")) : Card);
					})
				]
			]
		]
		+ SVerticalBox::Slot().FillHeight(1.f)[ Tools ]
	];

	auto Shown = [this]() { return bPanels ? EVisibility::Visible : EVisibility::Collapsed; };
	const TSharedRef<SAnatomiaCanvas> MouseSurface = SNew(SAnatomiaCanvas, this);
	Interface = SNew(SOverlay)
		+ SOverlay::Slot()[ MouseSurface ]
		+ SOverlay::Slot().HAlign(HAlign_Left)
		[ SNew(SBox).WidthOverride(290.f).Visibility_Lambda(Shown)[ Left ] ]
		+ SOverlay::Slot().HAlign(HAlign_Right)
		[ SNew(SBox).WidthOverride(320.f).Visibility_Lambda(Shown)[ Right ] ]
		+ SOverlay::Slot().HAlign(HAlign_Fill).VAlign(VAlign_Bottom).Padding(300, 0, 330, 8)
		[
			SNew(STextBlock).Font(Small).AutoWrapText(true).Justification(ETextJustify::Center)
			.Visibility(EVisibility::HitTestInvisible)
			.Text_Lambda([this]()
			{
				return FText::FromString(bPanels
					? FString::Printf(TEXT("%s  |  %.0f images/s mesurées"), *Status, Fps) : FString());
			})
		];
	Viewport->AddViewportWidgetContent(Interface.ToSharedRef(), 10);
	FSlateApplication::Get().SetKeyboardFocus(MouseSurface);
}
