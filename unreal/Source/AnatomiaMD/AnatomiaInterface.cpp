#include "AnatomiaController.h"
#include "AnatomiaCanvas.h"
#include "AnatomiaShared.h"

#include "Brushes/SlateRoundedBoxBrush.h"
#include "Engine/GameViewportClient.h"
#include "Engine/World.h"
#include "Framework/Application/SlateApplication.h"
#include "Styling/CoreStyle.h"
#include "Styling/SlateTypes.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Input/SEditableTextBox.h"
#include "Widgets/Input/SSlider.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SScrollBox.h"
#include "Widgets/Layout/SWidgetSwitcher.h"
#include "Widgets/Layout/SWrapBox.h"
#include "Widgets/Notifications/SProgressBar.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SOverlay.h"
#include "Widgets/Text/STextBlock.h"
#include "Widgets/Views/SListView.h"
#include "Widgets/Views/STableRow.h"

using namespace AnatomiaUtil;

namespace
{
	FLinearColor Srgb(uint8 R, uint8 G, uint8 B, uint8 A = 255) { return FLinearColor(FColor(R, G, B, A)); }

	// Couleurs et formes de l'interface.
	struct FTheme
	{
		FLinearColor Accent = Srgb(56, 205, 224);
		FLinearColor Muted = Srgb(136, 150, 168);
		FLinearColor Ink = Srgb(233, 239, 245);
		FLinearColor Neutral = Srgb(33, 41, 53);
		FLinearColor Active = Srgb(13, 112, 132);
		FSlateRoundedBoxBrush Panel{ Srgb(11, 15, 21, 242), 14.f, Srgb(42, 52, 66), 1.f };
		FSlateRoundedBoxBrush Pill{ FLinearColor::White, 7.f };
		FButtonStyle Flat;

		const FSlateBrush* PanelImage() const { return &Panel; }
		const FSlateBrush* PillImage() const { return &Pill; }

		FTheme()
		{
			const FSlateRoundedBoxBrush None(FLinearColor(0.f, 0.f, 0.f, 0.f), 7.f);
			const FSlateRoundedBoxBrush Over(FLinearColor(1.f, 1.f, 1.f, 0.08f), 7.f);
			const FSlateRoundedBoxBrush Down(FLinearColor(1.f, 1.f, 1.f, 0.18f), 7.f);
			Flat.SetNormal(None).SetHovered(Over).SetPressed(Down)
				.SetNormalPadding(FMargin(0.f)).SetPressedPadding(FMargin(0.f));
		}
	};

	const FTheme& UiTheme()
	{
		static const FTheme Instance;
		return Instance;
	}

	FSlateFontInfo TextFont(float Size, bool bBold = false)
	{
		return bBold ? FCoreStyle::GetDefaultFontStyle("Bold", Size) : FCoreStyle::GetDefaultFontStyle("Regular", Size);
	}

	TFunction<FString()> UiFixed(const TCHAR* Value)
	{
		const FString Copy(Value);
		return [Copy]() { return Copy; };
	}

	// Bouton arrondi ; surligne tant que IsOn renvoie vrai.
	TSharedRef<SWidget> MakeButton(TFunction<FString()> Label, TFunction<void()> Action,
		TFunction<bool()> IsOn = nullptr, const TCHAR* Tip = TEXT(""))
	{
		return SNew(SBorder)
			.BorderImage(UiTheme().PillImage())
			.BorderBackgroundColor_Lambda([IsOn]() { return FSlateColor(IsOn && IsOn() ? UiTheme().Active : UiTheme().Neutral); })
			.Padding(0.f)
			[
				SNew(SButton)
				.ButtonStyle(&UiTheme().Flat)
				.IsFocusable(false)
				.HAlign(HAlign_Center)
				.ContentPadding(FMargin(6.f, 5.f))
				.ToolTipText(FText::FromString(Tip))
				.OnClicked_Lambda([Action]() { Action(); return FReply::Handled(); })
				[
					SNew(STextBlock)
					.Font(TextFont(9))
					.ColorAndOpacity(FSlateColor(UiTheme().Ink))
					.Text_Lambda([Label]() { return FText::FromString(Label()); })
				]
			];
	}

	TSharedRef<SWidget> MakeText(TFunction<FString()> Value, float Size, const FLinearColor& Color, bool bBold = false)
	{
		return SNew(STextBlock)
			.Font(TextFont(Size, bBold))
			.ColorAndOpacity(FSlateColor(Color))
			.AutoWrapText(true)
			.Text_Lambda([Value]() { return FText::FromString(Value()); });
	}

	TSharedRef<SWidget> UiSection(const TCHAR* Label) { return MakeText(UiFixed(Label), 9, UiTheme().Accent, true); }
	TSharedRef<SWidget> UiHint(const TCHAR* Label) { return MakeText(UiFixed(Label), 9, UiTheme().Muted); }

	// Boutons de largeur egale sur une ligne.
	TSharedRef<SWidget> UiRow(const TArray<TSharedRef<SWidget>>& Items)
	{
		TSharedRef<SHorizontalBox> Box = SNew(SHorizontalBox);
		for (const TSharedRef<SWidget>& Item : Items)
		{
			Box->AddSlot().FillWidth(1.f).Padding(2.f)[ Item ];
		}
		return Box;
	}

	// Boutons a leur largeur naturelle, avec retour a la ligne si la place manque.
	TSharedRef<SWidget> UiFlow(const TArray<TSharedRef<SWidget>>& Items)
	{
		TSharedRef<SWrapBox> Box = SNew(SWrapBox).UseAllottedSize(true);
		for (const TSharedRef<SWidget>& Item : Items)
		{
			Box->AddSlot().Padding(2.f)[ Item ];
		}
		return Box;
	}

	TSharedRef<SWidget> UiStrip(const TArray<TSharedRef<SWidget>>& Items)
	{
		TSharedRef<SHorizontalBox> Box = SNew(SHorizontalBox);
		for (const TSharedRef<SWidget>& Item : Items)
		{
			Box->AddSlot().AutoWidth().Padding(2.f)[ Item ];
		}
		return Box;
	}

	void UiPush(const TSharedRef<SScrollBox>& Box, const TSharedRef<SWidget>& Item, float Top = 0.f)
	{
		Box->AddSlot().Padding(0.f, Top, 8.f, 0.f)[ Item ];
	}

	TSharedRef<SWidget> UiFramed(const TSharedRef<SWidget>& Content, float Pad = 14.f)
	{
		return SNew(SBorder).BorderImage(UiTheme().PanelImage()).Padding(Pad)[ Content ];
	}
}

void AAnatomiaController::BuildInterface()
{
	UGameViewportClient* Viewport = GetWorld()->GetGameViewport();
	if (!Viewport) return;

	// ---------------- Panneau gauche : recherche, acces rapides, liste, couches.
	TSharedRef<SWrapBox> Quick = SNew(SWrapBox).UseAllottedSize(true);
	auto AddQuick = [&Quick](const TCHAR* Label, TFunction<void()> Action)
	{
		Quick->AddSlot().Padding(2.f)[ MakeButton(UiFixed(Label), Action) ];
	};
	auto Visit = [this](const TCHAR* Label, const std::vector<std::string>& Wanted, const std::string& FactKey)
	{
		const FString Caption(Label);
		return TFunction<void()>([this, Caption, Wanted, FactKey]() { Explore(Wanted, Caption, FactKey); });
	};
	AddQuick(TEXT("Corps entier"), [this]() { ResetAll(); });
	AddQuick(TEXT("Cœur"), Visit(TEXT("Cœur"), {"heart"}, "heart"));
	AddQuick(TEXT("Encéphale"), Visit(TEXT("Encéphale"), {"brain"}, "brain"));
	AddQuick(TEXT("Poumons"), Visit(TEXT("Poumons"), {"right lung", "left lung"}, "* lung"));
	AddQuick(TEXT("Foie"), Visit(TEXT("Foie"), {"liver"}, "liver"));
	AddQuick(TEXT("Reins"), Visit(TEXT("Reins"), {"right kidney", "left kidney"}, "* kidney"));
	AddQuick(TEXT("Estomac"), Visit(TEXT("Estomac"), {"stomach"}, "stomach"));
	AddQuick(TEXT("Digestif"), Visit(TEXT("Appareil digestif"), {"alimentary system"}, "alimentary system"));
	AddQuick(TEXT("Squelette"), [this]() { ShowOnlyLayer(static_cast<int32>(anatomia::Layer::Skeleton)); });
	AddQuick(TEXT("Muscles"), [this]() { ShowOnlyLayer(static_cast<int32>(anatomia::Layer::Muscle)); });
	AddQuick(TEXT("Artères"), [this]() { ShowOnlyLayer(static_cast<int32>(anatomia::Layer::Artery)); });
	AddQuick(TEXT("Veines"), [this]() { ShowOnlyLayer(static_cast<int32>(anatomia::Layer::Vein)); });

	TSharedRef<SVerticalBox> LayerRows = SNew(SVerticalBox);
	for (int32 i = 0; i < LayerCount; i += 2)
	{
		auto LayerButton = [this](int32 Index)
		{
			return MakeButton(
				[this, Index]()
				{
					static const TCHAR* Short[] = { TEXT("Peau"), TEXT("Muscles"), TEXT("Squelette"), TEXT("Artères"),
						TEXT("Veines"), TEXT("Nerfs"), TEXT("Organes"), TEXT("Autres") };
					return FString(Short[Index]) + (LayerState[Index] == 1 ? TEXT(" · verre") : TEXT(""));
				},
				[this, Index]() { CycleLayer(Index); },
				[this, Index]() { return LayerState[Index] != 2; },
				TEXT("Clic : visible, translucide, masqué"));
		};
		LayerRows->AddSlot().AutoHeight()[ UiRow({ LayerButton(i), LayerButton(i + 1) }) ];
	}

	TSharedRef<SWidget> Left = UiFramed(
		SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight()[ MakeText(UiFixed(TEXT("ANATOMIA MD")), 17, UiTheme().Ink, true) ]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 10)
		[ UiHint(TEXT("Atlas anatomique 3D · non validé médicalement")) ]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 8)
		[
			SNew(SEditableTextBox)
			.HintText(FText::FromString(TEXT("Rechercher : cœur, fémur, rein...")))
			.OnTextChanged_Lambda([this](const FText& Value) { Filter(Value.ToString()); })
			// Entree : affiche le premier resultat.
			.OnTextCommitted_Lambda([this](const FText& Value, ETextCommit::Type Commit)
			{
				if (Commit != ETextCommit::OnEnter || Value.IsEmpty() || Results.Num() == 0) return;
				SelectConcept(*Results[0]);
				FocusViewSoon();
			})
		]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 6)[ Quick ]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 2, 0, 2)[ UiSection(TEXT("VISITES GUIDÉES")) ]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 8)
		[
			UiRow({ MakeButton(UiFixed(TEXT("Sang")), [this]() { StartTour(0); }, [this]() { return TourIndex == 0; }),
				MakeButton(UiFixed(TEXT("Digestion")), [this]() { StartTour(1); }, [this]() { return TourIndex == 1; }),
				MakeButton(UiFixed(TEXT("Air")), [this]() { StartTour(2); }, [this]() { return TourIndex == 2; }) })
		]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 4)
		[
			UiRow({ MakeButton(UiFixed(TEXT("Composants")), [this]() { ShowComponents(); }, nullptr,
					TEXT("Lister ce que contient la sélection")),
				MakeButton(UiFixed(TEXT("Toute la liste")), [this]() { Filter(SearchText); }) })
		]
		+ SVerticalBox::Slot().FillHeight(1.f)
		[
			SAssignNew(List, SListView<TSharedPtr<int32>>)
			.ListItemsSource(&Results)
			.SelectionMode(ESelectionMode::Single)
			.OnGenerateRow_Lambda([this](TSharedPtr<int32> Item, const TSharedRef<STableViewBase>& Table) -> TSharedRef<ITableRow>
			{
				const std::string& English = Concepts[*Item].name;
				return SNew(STableRow<TSharedPtr<int32>>, Table).Padding(FMargin(4.f, 2.f))
				[
					SNew(SVerticalBox)
					+ SVerticalBox::Slot().AutoHeight()
					[ SNew(STextBlock).Font(TextFont(10)).ColorAndOpacity(FSlateColor(UiTheme().Ink))
						.Text(FText::FromString(Display(English))) ]
					+ SVerticalBox::Slot().AutoHeight()
					[ SNew(STextBlock).Font(TextFont(8)).ColorAndOpacity(FSlateColor(UiTheme().Muted))
						.Text(FText::FromString(Wide(English))) ]
				];
			})
			.OnSelectionChanged_Lambda([this](TSharedPtr<int32> Item, ESelectInfo::Type Info)
			{
				if (!Item.IsValid() || Info == ESelectInfo::Direct) return;
				SelectConcept(*Item);
				FocusViewSoon();
			})
		]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 8, 0, 2)[ UiSection(TEXT("COUCHES")) ]
		+ SVerticalBox::Slot().AutoHeight()[ LayerRows ]);

	// ---------------- Panneau droit : fiche et reglages par onglets.
	auto Slider = [this](float AAnatomiaController::* Member)
	{
		return SNew(SSlider)
			.IsFocusable(false)
			.Value_Lambda([this, Member]() { return this->*Member; })
			.OnValueChanged_Lambda([this, Member](float Value) { this->*Member = Value; Apply(); });
	};

	// Onglet 0 : fiche.
	TSharedRef<SScrollBox> Sheet = SNew(SScrollBox);
	UiPush(Sheet, MakeText([this]()
		{
			if (bQuizWaiting) return QuizMessage;
			if (TitleText.IsEmpty())
			{
				return FString(TEXT("Cliquez une structure du modèle, choisissez-la dans la liste ou utilisez un accès rapide.\n\n")
					TEXT("Glisser : tourner\nClic droit ou Maj : déplacer\nMolette : zoom\nDouble clic : isoler\nF1 : tous les raccourcis"));
			}
			return FactText.IsEmpty() ? FString(TEXT("Pas encore de fiche pour cette structure.")) : FactText;
		}, 10, UiTheme().Ink));
	UiPush(Sheet, MakeText([this]()
		{
			return bQuizWaiting || FactText.IsEmpty() ? FString() : FString(TEXT("Fiche non relue par un professionnel de santé."));
		}, 8, UiTheme().Accent), 8.f);
	UiPush(Sheet, MakeText([this]() { return bQuizWaiting ? FString() : DetailText; }, 9, UiTheme().Muted), 12.f);

	// Onglet 1 : coupe.
	TSharedRef<SScrollBox> Cut = SNew(SScrollBox);
	auto PlaneButton = [this](const TCHAR* Label, int32 Axis)
	{
		return MakeButton(UiFixed(Label), [this, Axis]() { ClipAxis = ClipAxis == Axis ? 0 : Axis; Apply(); },
			[this, Axis]() { return ClipAxis == Axis; });
	};
	UiPush(Cut, UiSection(TEXT("PLAN DE COUPE")));
	UiPush(Cut, UiRow({ PlaneButton(TEXT("Axiale"), 1), PlaneButton(TEXT("Coronale"), 2), PlaneButton(TEXT("Sagittale"), 3) }), 4.f);
	UiPush(Cut, UiRow({ MakeButton(UiFixed(TEXT("Inverser")), [this]() { bClipFlip = !bClipFlip; Apply(); }),
		MakeButton(UiFixed(TEXT("Section remplie")), [this]() { bSectionFill = !bSectionFill; Apply(); },
			[this]() { return bSectionFill; }),
		MakeButton(UiFixed(TEXT("Sans coupe")), [this]() { ClipAxis = 0; Apply(); }) }));
	UiPush(Cut, UiHint(TEXT("Position du plan")), 10.f);
	UiPush(Cut, Slider(&AAnatomiaController::ClipPosition));
	UiPush(Cut, UiHint(TEXT("Inclinaison (coupe oblique)")), 6.f);
	UiPush(Cut, Slider(&AAnatomiaController::ClipTilt));
	UiPush(Cut, UiHint(TEXT("Coupe géométrique : ce n'est pas une image radiologique.")), 10.f);

	// Onglet 2 : outils.
	TSharedRef<SScrollBox> Kit = SNew(SScrollBox);
	UiPush(Kit, UiSection(TEXT("MESURE ET REPÈRES")));
	UiPush(Kit, UiRow({ MakeButton(UiFixed(TEXT("Mesurer (M)")), [this]() { SetClickMode(EAnatomiaClick::Measure); },
			[this]() { return ClickMode == EAnatomiaClick::Measure; }),
		MakeButton(UiFixed(TEXT("Poser un repère")), [this]() { SetClickMode(EAnatomiaClick::Marker); },
			[this]() { return ClickMode == EAnatomiaClick::Marker; }) }), 4.f);
	UiPush(Kit, SNew(SEditableTextBox)
		.HintText(FText::FromString(TEXT("Note du prochain repère (sans donnée patient)")))
		.OnTextChanged_Lambda([this](const FText& Value) { NoteText = Value.ToString(); }), 2.f);
	UiPush(Kit, UiRow({ MakeButton(UiFixed(TEXT("Effacer tous les repères")), [this]() { ClearMarkers(); }) }));
	UiPush(Kit, UiSection(TEXT("VUES ENREGISTRÉES")), 12.f);
	for (int32 ViewSlot = 1; ViewSlot <= 3; ++ViewSlot)
	{
		const FString Store = FString::Printf(TEXT("Enregistrer %d"), ViewSlot);
		const FString Recall = FString::Printf(TEXT("Rappeler %d"), ViewSlot);
		UiPush(Kit, UiRow({ MakeButton(UiFixed(*Store), [this, ViewSlot]() { SaveView(ViewSlot); }),
			MakeButton(UiFixed(*Recall), [this, ViewSlot]() { LoadView(ViewSlot); }) }));
	}
	UiPush(Kit, UiSection(TEXT("EXERCICE : LOCALISER")), 12.f);
	UiPush(Kit, UiRow({ MakeButton(UiFixed(TEXT("Nouvelle question")), [this]() { StartQuiz(); }),
		MakeButton(UiFixed(TEXT("Arrêter")), [this]() { StopQuiz(); }) }), 4.f);
	UiPush(Kit, MakeText([this]() { return QuizMessage; }, 10, UiTheme().Ink), 4.f);

	// Onglet 3 : affichage.
	TSharedRef<SScrollBox> Look = SNew(SScrollBox);
	auto ViewButton = [this](const TCHAR* Label, float Yaw, float Pitch)
	{
		return MakeButton(UiFixed(Label), [this, Yaw, Pitch]() { SetView(Yaw, Pitch); });
	};
	UiPush(Look, UiSection(TEXT("CAMÉRA")));
	UiPush(Look, UiRow({ ViewButton(TEXT("Face"), -90.f, 0.f), ViewButton(TEXT("Dos"), 90.f, 0.f), ViewButton(TEXT("Dessus"), -90.f, -89.f) }), 4.f);
	UiPush(Look, UiRow({ ViewButton(TEXT("Profil droit"), 0.f, 0.f), ViewButton(TEXT("Profil gauche"), 180.f, 0.f) }));
	UiPush(Look, UiRow({ MakeButton(UiFixed(TEXT("Rotation automatique")), [this]() { bTurntable = !bTurntable; },
		[this]() { return bTurntable; }) }));
	UiPush(Look, UiSection(TEXT("RENDU")), 12.f);
	UiPush(Look, UiRow({ MakeButton(
		[this]() { return FString(bNaturalColors ? TEXT("Couleurs : naturelles approximatives") : TEXT("Couleurs : pédagogiques")); },
		[this]() { bNaturalColors = !bNaturalColors; Apply(); }) }), 4.f);
	UiPush(Look, UiRow({ MakeButton(
		[this]()
		{
			static const TCHAR* Names[] = { TEXT("neutre"), TEXT("studio"), TEXT("rasant") };
			return FString::Printf(TEXT("Éclairage : %s"), Names[Lighting]);
		},
		[this]() { CycleLighting(); }) }));
	UiPush(Look, UiRow({ MakeButton(
		[this]()
		{
			static const TCHAR* Names[] = { TEXT("Économie"), TEXT("Performance"), TEXT("Équilibré"), TEXT("Haute qualité"), TEXT("Ultra") };
			return FString(TEXT("Profil graphique : ")) + (Quality < 0 ? TEXT("par défaut") : Names[Quality]);
		},
		[this]() { CycleQuality(); }) }));
	UiPush(Look, UiRow({ MakeButton(UiFixed(TEXT("Lissage des surfaces")), [this]() { bSmooth = !bSmooth; Apply(); },
		[this]() { return bSmooth; }, TEXT("Affichage seulement, jusqu'à 300 pièces ; mesures sur la géométrie d'origine")) }));
	UiPush(Look, UiRow({ MakeButton(UiFixed(TEXT("Mode présentation (P)")), [this]() { bPanels = false; Announce(TEXT("P : réafficher les panneaux")); }) }));

	TSharedRef<SWidget> Pages = SNew(SWidgetSwitcher)
		.WidgetIndex_Lambda([this]() { return Tab; })
		+ SWidgetSwitcher::Slot()[ Sheet ]
		+ SWidgetSwitcher::Slot()[ Cut ]
		+ SWidgetSwitcher::Slot()[ Kit ]
		+ SWidgetSwitcher::Slot()[ Look ];

	auto TabButton = [this](const TCHAR* Label, int32 Index)
	{
		return MakeButton(UiFixed(Label), [this, Index]() { Tab = Index; }, [this, Index]() { return Tab == Index; });
	};
	TArray<TSharedRef<SWidget>> Header = {
		MakeButton(UiFixed(TEXT("Capture")), [this]() { CaptureImage(); }, nullptr, TEXT("Enregistrer une image PNG (C)")),
		MakeButton(UiFixed(TEXT("Dossier")), [this]() { OpenCaptureFolder(); }, nullptr, TEXT("Ouvrir le dossier des images")),
		MakeButton(UiFixed(TEXT("Aide")), [this]() { bHelp = !bHelp; }, nullptr, TEXT("Raccourcis (F1)")) };
	if (!GIsEditor)
	{
		Header.Add(MakeButton(UiFixed(TEXT("Fenêtre")), [this]() { ToggleWindowMode(); }, nullptr, TEXT("Plein écran ou fenêtre (F11)")));
	}
	Header.Add(MakeButton(UiFixed(TEXT("Quitter")), [this]() { QuitApplication(); }));

	TSharedRef<SWidget> Right = UiFramed(
		SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 10)[ UiFlow(Header) ]
		+ SVerticalBox::Slot().AutoHeight()
		[ MakeText([this]() { return bQuizWaiting ? FString(TEXT("Exercice")) : (TitleText.IsEmpty() ? FString(TEXT("Explorer")) : TitleText); },
			17, UiTheme().Ink, true) ]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 8)
		[ MakeText([this]() { return bQuizWaiting ? FString() : SubtitleText; }, 9, UiTheme().Muted) ]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 10)
		[ UiRow({ TabButton(TEXT("Fiche"), 0), TabButton(TEXT("Coupe"), 1), TabButton(TEXT("Outils"), 2), TabButton(TEXT("Affichage"), 3) }) ]
		+ SVerticalBox::Slot().FillHeight(1.f)[ Pages ]);

	// ---------------- Barre d'outils du bas.
	TSharedRef<SWidget> Dock = UiFramed(
		SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight()
		[
			UiStrip({ MakeButton(UiFixed(TEXT("Isoler")), [this]() { Isolate(); }, nullptr, TEXT("I")),
				MakeButton(UiFixed(TEXT("Masquer")), [this]() { HideSelection(); }, nullptr, TEXT("H")),
				MakeButton(UiFixed(TEXT("Recadrer")), [this]() { Frame(); }, nullptr, TEXT("F")),
				MakeButton(UiFixed(TEXT("Parent")), [this]() { SelectBroader(); }, nullptr, TEXT("Sélectionner l'ensemble supérieur")),
				MakeButton(UiFixed(TEXT("Contexte")), [this]() { bGhostOthers = !bGhostOthers; Apply(); },
					[this]() { return bGhostOthers; }, TEXT("Le reste du corps devient translucide")),
				MakeButton(UiFixed(TEXT("Annuler")), [this]() { Atlas.Undo(); Apply(); }, nullptr, TEXT("Ctrl + Z")),
				MakeButton(UiFixed(TEXT("Rétablir")), [this]() { Atlas.Redo(); Apply(); }, nullptr, TEXT("Ctrl + Y")),
				MakeButton(UiFixed(TEXT("Réinitialiser")), [this]() { ResetAll(); }) })
		]
		+ SVerticalBox::Slot().AutoHeight()
		[
			SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().AutoWidth().Padding(2.f)
			[ MakeButton(UiFixed(TEXT("Cœur battant")), [this]() { ToggleBeat(); }, [this]() { return bBeat; },
				TEXT("Animation illustrative (B)")) ]
			+ SHorizontalBox::Slot().AutoWidth().Padding(2.f)
			[ MakeButton(UiFixed(TEXT("Respiration")), [this]() { ToggleBreathing(); }, [this]() { return bBreathe; },
				TEXT("Animation illustrative (R)")) ]
			+ SHorizontalBox::Slot().AutoWidth().Padding(2.f)
			[ MakeButton(UiFixed(TEXT("Étiquettes")), [this]() { bLabels = !bLabels; }, [this]() { return bLabels; },
				TEXT("Noms des pièces affichées (T)")) ]
			+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(12.f, 0.f, 6.f, 0.f)
			[ UiHint(TEXT("Vue éclatée")) ]
			+ SHorizontalBox::Slot().FillWidth(1.f).VAlign(VAlign_Center)
			[
				SNew(SSlider)
				.IsFocusable(false)
				.Value_Lambda([this]() { return Explode; })
				.OnValueChanged_Lambda([this](float Value) { SetExplode(Value); })
			]
		], 8.f);

	// ---------------- Carte de la visite guidee.
	TSharedRef<SWidget> TourCard = SNew(SBox).WidthOverride(540.f)
	[
		UiFramed(SNew(SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight()
			[
				MakeText([this]()
				{
					return TourIndex == INDEX_NONE ? FString() : Wide(Tours[TourIndex].title)
						+ FString::Printf(TEXT("  ·  étape %d / %d"), StepIndex + 1, static_cast<int32>(Tours[TourIndex].steps.size()));
				}, 10, UiTheme().Accent, true)
			]
			+ SVerticalBox::Slot().AutoHeight().Padding(0, 6, 0, 6)
			[
				MakeText([this]()
				{
					return TourIndex == INDEX_NONE ? FString() : Wide(Tours[TourIndex].steps[StepIndex].text);
				}, 12, UiTheme().Ink)
			]
			+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 8)
			[
				MakeText([this]()
				{
					return TourIndex == INDEX_NONE ? FString() : Wide(Tours[TourIndex].source) + TEXT("  ·  non relue");
				}, 8, UiTheme().Muted)
			]
			+ SVerticalBox::Slot().AutoHeight()
			[
				UiRow({ MakeButton(UiFixed(TEXT("Précédent")), [this]() { MoveTour(-1); }),
					MakeButton(UiFixed(TEXT("Lecture auto")), [this]() { bTourPlay = !bTourPlay; TourClock = 0.f; },
						[this]() { return bTourPlay; }),
					MakeButton(UiFixed(TEXT("Suivant (Espace)")), [this]() { MoveTour(1); }),
					MakeButton(UiFixed(TEXT("Quitter la visite")), [this]() { StopTour(); }) })
			])
	];

	// ---------------- Chargement et aide.
	TSharedRef<SWidget> Loading = SNew(SBox).WidthOverride(440.f)
	[
		UiFramed(SNew(SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight()[ MakeText(UiFixed(TEXT("ANATOMIA MD")), 20, UiTheme().Ink, true) ]
			+ SVerticalBox::Slot().AutoHeight().Padding(0, 6, 0, 10)
			[ MakeText([this]() { return Status; }, 10, UiTheme().Muted) ]
			+ SVerticalBox::Slot().AutoHeight()
			[
				SNew(SProgressBar).Percent_Lambda([this]()
				{
					return TOptional<float>(Pending.Num() > 0 ? static_cast<float>(NextFile) / static_cast<float>(Pending.Num()) : 0.f);
				})
			], 22.f)
	];
	TSharedRef<SWidget> Help = SNew(SBox).WidthOverride(460.f)
	[
		UiFramed(SNew(SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight()[ MakeText(UiFixed(TEXT("Raccourcis")), 16, UiTheme().Ink, true) ]
			+ SVerticalBox::Slot().AutoHeight().Padding(0, 10, 0, 12)
			[ MakeText(UiFixed(
				TEXT("Glisser : tourner · Clic droit ou Maj : déplacer · Molette : zoom · Flèches : tourner\n")
				TEXT("Clic : sélectionner · Ctrl + clic : ajouter · Double clic : isoler\n\n")
				TEXT("I isoler · H masquer · F recadrer · M mesurer\n")
				TEXT("B cœur battant · R respiration · C capture · T étiquettes\n")
				TEXT("Visite : Espace suivant · Retour arrière précédent · Échap quitter\n")
				TEXT("P présentation · F11 fenêtre · Ctrl + Z / Ctrl + Y\n")
				TEXT("1 face · 2 dos · 3 profil · 4 dessus · Origine : corps entier · Échap : désélectionner\n")
				TEXT("Recherche : Entrée affiche le premier résultat\n\n")
				TEXT("Modèles : BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International. ")
				TEXT("Couleurs, grain, sections et animations illustratifs. Outil non validé médicalement, sans usage diagnostique.")),
				10, UiTheme().Ink) ]
			+ SVerticalBox::Slot().AutoHeight()[ UiRow({ MakeButton(UiFixed(TEXT("Fermer")), [this]() { bHelp = false; }) }) ], 22.f)
	];

	// ---------------- Assemblage. Les conteneurs laissent passer la souris vers la vue 3D.
	auto Chrome = [this]() { return bPanels ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; };
	const TSharedRef<SAnatomiaCanvas> MouseSurface = SNew(SAnatomiaCanvas, this);
	Interface = SNew(SOverlay)
		.Visibility(EVisibility::SelfHitTestInvisible)
		+ SOverlay::Slot()[ MouseSurface ]
		+ SOverlay::Slot().HAlign(HAlign_Left).Padding(10.f)
		[ SNew(SBox).WidthOverride(290.f).Visibility_Lambda(Chrome)[ Left ] ]
		+ SOverlay::Slot().HAlign(HAlign_Right).Padding(10.f)
		[ SNew(SBox).WidthOverride(330.f).Visibility_Lambda(Chrome)[ Right ] ]
		+ SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Bottom).Padding(310.f, 0.f, 350.f, 44.f)
		[ SNew(SBox).Visibility_Lambda(Chrome)[ Dock ] ]
		+ SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Bottom).Padding(310.f, 0.f, 350.f, 140.f)
		[
			SNew(SBox).Visibility_Lambda([this]()
			{
				return TourIndex != INDEX_NONE ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed;
			})[ TourCard ]
		]
		+ SOverlay::Slot().HAlign(HAlign_Fill).VAlign(VAlign_Bottom).Padding(310.f, 0.f, 350.f, 10.f)
		[
			SNew(STextBlock).Font(TextFont(8)).ColorAndOpacity(FSlateColor(UiTheme().Muted))
			.AutoWrapText(true).Justification(ETextJustify::Center)
			.Visibility(EVisibility::HitTestInvisible)
			.Text_Lambda([this]()
			{
				return FText::FromString(bPanels && NextFile >= Pending.Num() && Pending.Num() > 0
					? FString::Printf(TEXT("%s  |  %.0f images/s mesurées"), *Status, Fps) : FString());
			})
		]
		+ SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Center)
		[
			SNew(SBox).Visibility_Lambda([this]()
			{
				return NextFile < Pending.Num() || Pending.Num() == 0 ? EVisibility::HitTestInvisible : EVisibility::Collapsed;
			})[ Loading ]
		]
		+ SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Center)
		[
			SNew(SBox).Visibility_Lambda([this]() { return bHelp ? EVisibility::Visible : EVisibility::Collapsed; })[ Help ]
		];
	ViewSurface = MouseSurface;
	Viewport->AddViewportWidgetContent(Interface.ToSharedRef(), 10);
	FSlateApplication::Get().SetKeyboardFocus(MouseSurface);
}
