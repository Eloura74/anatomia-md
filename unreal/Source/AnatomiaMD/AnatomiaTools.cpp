#include "AnatomiaController.h"
#include "AnatomiaShared.h"

#include "Components/DirectionalLightComponent.h"
#include "Engine/Engine.h"
#include "GameFramework/GameUserSettings.h"
#include "GameFramework/HUD.h"
#include "HAL/IConsoleManager.h"
#include "HAL/PlatformProcess.h"
#include "Kismet/KismetSystemLibrary.h"
#include "Misc/DateTime.h"
#include "ProceduralMeshComponent.h"
#include "UnrealClient.h"
#include "Widgets/SWidget.h"

using namespace AnatomiaUtil;

void AAnatomiaController::Announce(const FString& Text)
{
	Message = Text;
	MessageTime = 3.5f;
}

void AAnatomiaController::SetHovered(int32 Index)
{
	if (Index == Hovered) return;
	const int32 Previous = Hovered;
	Hovered = Index;
	if (Meshes.IsValidIndex(Previous)) ApplyMaterial(Previous);
	if (Meshes.IsValidIndex(Hovered)) ApplyMaterial(Hovered);
}

void AAnatomiaController::UpdateHover(float DeltaTime)
{
	HoverDelay -= DeltaTime;
	if (bDragging || !bMouseOnView || NextFile < Pending.Num()) { SetHovered(INDEX_NONE); return; }
	if (HoverDelay > 0.f) return;
	HoverDelay = 0.05f;
	int32 Index = INDEX_NONE;
	FVector Point;
	SetHovered(TraceMesh(Index, Point) ? Index : INDEX_NONE);
}

void AAnatomiaController::SetClickMode(EAnatomiaClick Mode)
{
	ClickMode = ClickMode == Mode ? EAnatomiaClick::Select : Mode;
	MeasurePoints.Reset();
	if (ClickMode == EAnatomiaClick::Measure) Announce(TEXT("Mesure : cliquez deux points sur le modèle."));
	if (ClickMode == EAnatomiaClick::Marker) Announce(TEXT("Repère : cliquez sur le modèle."));
}

void AAnatomiaController::AddMeasurePoint(const FVector& Point)
{
	if (Explode > 0.f) { Announce(TEXT("Mesure impossible en vue éclatée.")); return; }
	if (bBeat || bBreathe) { Announce(TEXT("Arrêtez l'animation pour mesurer.")); return; }
	if (MeasurePoints.Num() >= 2) MeasurePoints.Reset();
	MeasurePoints.Add(Point);
}

void AAnatomiaController::AddMarker(int32 Index, const FVector& Point)
{
	if (Explode > 0.f) { Announce(TEXT("Repère impossible en vue éclatée.")); return; }
	if (bBeat || bBreathe) { Announce(TEXT("Arrêtez l'animation pour poser un repère.")); return; }
	const std::vector<std::string>& Names = PartNames[Parts[Index].Id];
	std::string Text = TCHAR_TO_UTF8(*Display(Names.empty() ? Parts[Index].Id : Names.front()));
	if (!NoteText.IsEmpty()) Text = std::string(TCHAR_TO_UTF8(*NoteText)) + " (" + Text + ")";
	Markers.push_back({Point.X, Point.Y, Point.Z, Text});
	if (!WriteText(SaveDir() / TEXT("reperes.txt"), anatomia::SerializeMarkers(Markers)))
	{
		Announce(TEXT("Repère non enregistré sur le disque."));
	}
}

void AAnatomiaController::ClearMarkers()
{
	Markers.clear();
	WriteText(SaveDir() / TEXT("reperes.txt"), std::string());
	Announce(TEXT("Repères effacés."));
}

void AAnatomiaController::SaveView(int32 Slot)
{
	static_assert(LayerCount == 8, "ViewState doit suivre le nombre de couches");
	anatomia::ViewState V;
	V.target[0] = ViewTargetPoint.X;
	V.target[1] = ViewTargetPoint.Y;
	V.target[2] = ViewTargetPoint.Z;
	V.yaw = ViewYaw;
	V.pitch = ViewPitch;
	V.distance = ViewDistance;
	for (int32 i = 0; i < LayerCount; ++i) V.layers[i] = LayerState[i];
	V.clipAxis = ClipAxis;
	V.clipFlip = bClipFlip ? 1 : 0;
	V.ghost = bGhostOthers ? 1 : 0;
	V.clipPosition = ClipPosition;
	V.clipTilt = ClipTilt;
	V.explode = Explode;
	V.hidden = Atlas.Hidden();
	const bool bSaved = WriteText(SaveDir() / FString::Printf(TEXT("vue_%d.txt"), Slot), anatomia::SerializeView(V));
	Announce(bSaved ? FString::Printf(TEXT("Vue %d enregistrée."), Slot)
		: FString::Printf(TEXT("Échec d'enregistrement de la vue %d."), Slot));
}

void AAnatomiaController::LoadView(int32 Slot)
{
	anatomia::ViewState V;
	if (!anatomia::ParseView(ReadText(SaveDir() / FString::Printf(TEXT("vue_%d.txt"), Slot)), V))
	{
		Announce(FString::Printf(TEXT("Aucune vue %d enregistrée."), Slot));
		return;
	}
	StopTour();
	StopQuiz();
	ViewTargetPoint = FVector(V.target[0], V.target[1], V.target[2]);
	SetView(static_cast<float>(V.yaw), static_cast<float>(V.pitch));
	ViewDistance = static_cast<float>(V.distance);
	for (int32 i = 0; i < LayerCount; ++i) LayerState[i] = V.layers[i];
	ClipAxis = V.clipAxis;
	bClipFlip = V.clipFlip != 0;
	bGhostOthers = V.ghost != 0;
	ClipPosition = static_cast<float>(V.clipPosition);
	ClipTilt = static_cast<float>(V.clipTilt);
	Explode = static_cast<float>(V.explode);
	LayoutParts.clear();
	Atlas.SetHidden(V.hidden);
	Apply();
}

void AAnatomiaController::StartQuiz()
{
	StopTour();
	TArray<int32> Candidates;
	for (int32 i = 0; i < static_cast<int32>(Concepts.size()); ++i)
	{
		const std::set<std::string>& Elements = Concepts[i].elements;
		if (Elements.size() > 6) continue;
		for (const std::string& E : Elements)
		{
			if (MeshById.count(E) && IsShown(MeshById.at(E))) { Candidates.Add(i); break; }
		}
	}
	if (Candidates.Num() == 0) { Announce(TEXT("Aucune structure disponible pour l'exercice.")); return; }
	bQuizWaiting = false;
	bGhostOthers = false;
	ClickMode = EAnatomiaClick::Select;
	Select({}, std::string(), FString());
	QuizTarget = Candidates[FMath::RandRange(0, Candidates.Num() - 1)];
	bQuizWaiting = true;
	QuizMessage = TEXT("Cliquez sur : ") + Display(Concepts[QuizTarget].name);
}

void AAnatomiaController::AnswerQuiz(int32 Index)
{
	if (QuizTarget == INDEX_NONE) return;
	const bool bCorrect = Concepts[QuizTarget].elements.count(Parts[Index].Id) > 0;
	bQuizWaiting = false;
	++QuizTotal;
	if (bCorrect) ++QuizScore;
	const anatomia::Concept& C = Concepts[QuizTarget];
	QuizMessage = FString::Printf(TEXT("%s : %s\nScore : %d / %d"),
		bCorrect ? TEXT("Exact") : TEXT("Raté, la réponse est en surbrillance"), *Display(C.name), QuizScore, QuizTotal);
	Select(C.elements, C.name, Wide(C.id));
	if (!bCorrect) Frame();
}

void AAnatomiaController::StopQuiz()
{
	bQuizWaiting = false;
	QuizTarget = INDEX_NONE;
	QuizScore = 0;
	QuizTotal = 0;
	QuizMessage.Reset();
}

void AAnatomiaController::CycleQuality()
{
	Quality = (Quality + 1) % 5;
	static const TCHAR* Groups[] = { TEXT("ViewDistance"), TEXT("AntiAliasing"), TEXT("Shadow"),
		TEXT("GlobalIllumination"), TEXT("Reflection"), TEXT("PostProcess"), TEXT("Texture"),
		TEXT("Effects"), TEXT("Shading") };
	auto SetVariable = [](const FString& Name, int32 Value)
	{
		if (IConsoleVariable* Variable = IConsoleManager::Get().FindConsoleVariable(*Name))
		{
			Variable->Set(Value, ECVF_SetByGameSetting);
		}
	};
	for (const TCHAR* Group : Groups) SetVariable(FString::Printf(TEXT("sg.%sQuality"), Group), Quality);
	static const int32 Resolution[] = { 60, 75, 100, 100, 100 };
	SetVariable(TEXT("sg.ResolutionQuality"), Resolution[Quality]);
}

void AAnatomiaController::CaptureImage()
{
	const FString Folder = SaveDir() / TEXT("Captures");
	IFileManager::Get().MakeDirectory(*Folder, true);
	const FString File = Folder / FString::Printf(TEXT("anatomia_%s.png"), *FDateTime::Now().ToString(TEXT("%Y%m%d_%H%M%S")));
	// Sans les panneaux : seule la vue 3D et ses annotations sont enregistrees.
	FScreenshotRequest::RequestScreenshot(File, false, false);
	Announce(TEXT("Image enregistrée (bouton Dossier pour l'ouvrir)."));
}

void AAnatomiaController::OpenCaptureFolder()
{
	const FString Folder = SaveDir() / TEXT("Captures");
	IFileManager::Get().MakeDirectory(*Folder, true);
	FPlatformProcess::ExploreFolder(*Folder);
}

void AAnatomiaController::ToggleWindowMode()
{
	UGameUserSettings* Settings = UGameUserSettings::GetGameUserSettings();
	if (GIsEditor || !Settings) return;
	const bool bWasFull = Settings->GetFullscreenMode() != EWindowMode::Windowed;
	Settings->SetFullscreenMode(bWasFull ? EWindowMode::Windowed : EWindowMode::WindowedFullscreen);
	Settings->SetScreenResolution(bWasFull ? FIntPoint(1600, 900) : Settings->GetDesktopResolution());
	Settings->ApplyResolutionSettings(false);
}

void AAnatomiaController::QuitApplication()
{
	UKismetSystemLibrary::QuitGame(this, this, EQuitPreference::Quit, false);
}

void AAnatomiaController::ApplyLighting()
{
	struct FRig { FRotator Rotation; float Intensity; };
	static const FRig Rigs[3][3] = {
		// Neutre, studio, rasant.
		{ { FRotator(-20, -25, 0), 2.2f }, { FRotator(-5, 40, 0), 1.6f }, { FRotator(25, 160, 0), 0.9f } },
		{ { FRotator(-35, -40, 0), 2.8f }, { FRotator(-5, 55, 0), 1.1f }, { FRotator(20, 165, 0), 1.1f } },
		{ { FRotator(-25, -75, 0), 3.6f }, { FRotator(0, 50, 0), 0.3f }, { FRotator(35, 140, 0), 0.9f } } };
	for (int32 i = 0; i < Lights.Num() && i < 3; ++i)
	{
		Lights[i]->SetRelativeRotation(Rigs[Lighting][i].Rotation);
		Lights[i]->SetIntensity(Rigs[Lighting][i].Intensity);
		Lights[i]->SetCastShadows(i == 0 && Lighting != 0);
	}
}

void AAnatomiaController::CycleLighting()
{
	Lighting = (Lighting + 1) % 3;
	ApplyLighting();
}

// Elements dessines par-dessus la scene : survol, mesure, reperes, orientation, echelle.
void AAnatomiaController::DrawOverlay(AHUD& Hud)
{
	UFont* Font = GEngine ? GEngine->GetMediumFont() : nullptr;
	int32 Width = 0, Height = 0;
	GetViewportSize(Width, Height);
	const FLinearColor Ink(0.92f, 0.95f, 0.97f), Accent(0.05f, 0.75f, 0.9f), Plate(0.f, 0.f, 0.f, 0.7f);

	auto F = [](double Value) { return static_cast<float>(Value); };
	auto Dot = [&Hud, Accent, F](const FVector2D& P) { Hud.DrawRect(Accent, F(P.X) - 4.f, F(P.Y) - 4.f, 8.f, 8.f); };
	auto Tag = [&Hud, Font, Ink, Plate](const FString& Text, float X, float Y)
	{
		float W = 0.f, H = 0.f;
		Hud.GetTextSize(Text, W, H, Font, 1.f);
		Hud.DrawRect(Plate, X - 5.f, Y - 3.f, W + 10.f, H + 6.f);
		Hud.DrawText(Text, Ink, X, Y, Font, 1.f);
	};

	// Reperes enregistres (masques en vue eclatee).
	if (Explode <= 0.f)
	{
		for (const anatomia::Marker& M : Markers)
		{
			FVector2D P;
			if (!ProjectWorldLocationToScreen(FVector(M.x, M.y, M.z), P)) continue;
			Dot(P);
			Tag(Wide(M.text), F(P.X) + 10.f, F(P.Y) - 8.f);
		}
	}

	FVector2D A, B;
	if (MeasurePoints.Num() > 0 && ProjectWorldLocationToScreen(MeasurePoints[0], A))
	{
		Dot(A);
		if (MeasurePoints.Num() == 2 && ProjectWorldLocationToScreen(MeasurePoints[1], B))
		{
			Hud.DrawLine(F(A.X), F(A.Y), F(B.X), F(B.Y), Accent, 2.f);
			Dot(B);
			Tag(FString::Printf(TEXT("%.1f cm (modèle générique, non clinique)"),
				FVector::Dist(MeasurePoints[0], MeasurePoints[1])), F(A.X + B.X) * 0.5f, F(A.Y + B.Y) * 0.5f);
		}
	}

	if (Parts.size() > 0 && Meshes.IsValidIndex(Hovered) && !bQuizWaiting && QuizTarget == INDEX_NONE)
	{
		if (bMouseOnView)
		{
			const float X = static_cast<float>(MousePixel.X), Y = static_cast<float>(MousePixel.Y);
			const std::vector<std::string>& Names = PartNames[Parts[Hovered].Id];
			Tag(Display(Names.empty() ? Parts[Hovered].Id : Names.front()), X + 18.f, Y + 14.f);
		}
	}

	// Vue eclatee du corps entier : noms des colonnes. Sinon, etiquettes si demandees.
	if (Explode > 0.3f && bColumns && QuizTarget == INDEX_NONE)
	{
		TMap<int32, FBox> Columns;
		for (const int32 i : LayoutParts)
		{
			const int32 Layer = static_cast<int32>(anatomia::LayerOf(Parts[i].Category));
			if (!Columns.Contains(Layer)) Columns.Add(Layer, FBox(ForceInit));
			Columns[Layer] += Meshes[i]->Bounds.GetBox();
		}
		for (const TPair<int32, FBox>& Column : Columns)
		{
			FVector Top = Column.Value.GetCenter();
			Top.Z = Column.Value.Max.Z + 6.f;
			FVector2D P;
			if (ProjectWorldLocationToScreen(Top, P)) Tag(LayerName(Column.Key), F(P.X) - 30.f, F(P.Y));
		}
	}
	else if ((bLabels || Explode > 0.3f) && QuizTarget == INDEX_NONE)
	{
		DrawLabels(Hud);
	}

	// Indicateur d'orientation anatomique. +Y : avant, +Z : haut, -X : droite du sujet.
	const FRotator Rotation(OrbitPitch, OrbitYaw, 0.f);
	const FVector Right = FRotationMatrix(Rotation).GetUnitAxis(EAxis::Y);
	const FVector Up = FRotationMatrix(Rotation).GetUnitAxis(EAxis::Z);
	const float CX = Width * 0.5f, CY = 70.f;
	const FVector Axes[] = { FVector(0, 0, 1), FVector(0, 0, -1), FVector(0, 1, 0), FVector(0, -1, 0),
		FVector(-1, 0, 0), FVector(1, 0, 0) };
	const TCHAR* Labels[] = { TEXT("Haut"), TEXT("Bas"), TEXT("Avant"), TEXT("Arrière"), TEXT("Droite"), TEXT("Gauche") };
	for (int32 i = 0; i < 6; ++i)
	{
		const float DX = static_cast<float>(FVector::DotProduct(Axes[i], Right));
		const float DY = -static_cast<float>(FVector::DotProduct(Axes[i], Up));
		if (DX * DX + DY * DY < 0.1f) continue;
		Hud.DrawLine(CX, CY, CX + DX * 30.f, CY + DY * 30.f, Accent, 1.5f);
		Hud.DrawText(Labels[i], Ink, CX + DX * 48.f - 16.f, CY + DY * 44.f - 7.f, Font, 0.85f);
	}

	// Barre d'echelle, valable a la profondeur du point vise.
	FVector2D S0, S1;
	if (TourIndex == INDEX_NONE && ProjectWorldLocationToScreen(OrbitTarget, S0) && ProjectWorldLocationToScreen(OrbitTarget + Right * 10.f, S1))
	{
		const float PerCm = static_cast<float>(FVector2D::Distance(S0, S1)) / 10.f;
		float Cm = 1.f;
		for (const float Step : { 2.f, 5.f, 10.f, 20.f, 50.f })
		{
			if (Step * PerCm <= 180.f) Cm = Step;
		}
		const float Length = Cm * PerCm;
		const float BX = CX - Length * 0.5f, BY = Height - 150.f;
		Hud.DrawLine(BX, BY, BX + Length, BY, Ink, 2.f);
		Hud.DrawLine(BX, BY - 5.f, BX, BY + 5.f, Ink, 2.f);
		Hud.DrawLine(BX + Length, BY - 5.f, BX + Length, BY + 5.f, Ink, 2.f);
		Hud.DrawText(FString::Printf(TEXT("%.0f cm"), Cm), Ink, CX - 14.f, BY - 24.f, Font, 0.9f);
	}

	if (bBeat || bBreathe) Tag(TEXT("Animation illustrative, non physiologique"), CX - 140.f, 130.f);
	// Le message n'apparait pas sur l'image capturee.
	if (MessageTime > 0.f && !FScreenshotRequest::IsScreenshotRequested()) Tag(Message, CX - 160.f, 160.f);
	if (bQuizWaiting) Tag(QuizMessage, CX - 160.f, 190.f);
}

// Etiquettes en deux colonnes de part et d'autre du modele, sans chevauchement.
void AAnatomiaController::DrawLabels(AHUD& Hud)
{
	UFont* Font = GEngine ? GEngine->GetMediumFont() : nullptr;
	int32 Width = 0, Height = 0;
	GetViewportSize(Width, Height);
	FVector Normal;
	float Offset = 0.f;
	ClipPlane(Normal, Offset);

	// Les plus grandes pieces d'abord, une seule etiquette par nom.
	std::vector<std::pair<double, int32>> Candidates;
	for (int32 i = 0; i < Meshes.Num(); ++i)
	{
		if (!IsShown(i) || Parts[i].bGhost) continue;
		if (ClipAxis != 0 && FVector::DotProduct(Normal, Parts[i].Center) > Offset) continue;
		Candidates.push_back({Parts[i].Half.SizeSquared(), i});
	}
	std::sort(Candidates.begin(), Candidates.end(),
		[](const std::pair<double, int32>& A, const std::pair<double, int32>& B) { return A.first > B.first; });

	struct FLabel { FString Text; FVector2D Anchor; };
	std::vector<FLabel> Labels;
	std::set<std::string> Seen;
	for (const std::pair<double, int32>& Candidate : Candidates)
	{
		if (Labels.size() >= 36) break;
		const std::vector<std::string>& Names = PartNames[Parts[Candidate.second].Id];
		if (Names.empty() || !Seen.insert(Names.front()).second) continue;
		FVector2D P;
		if (!ProjectWorldLocationToScreen(Meshes[Candidate.second]->Bounds.Origin, P)) continue;
		Labels.push_back({Display(Names.front()), P});
	}
	if (Labels.empty()) return;

	double MinX = Labels[0].Anchor.X, MaxX = Labels[0].Anchor.X, Mean = 0.0;
	for (const FLabel& L : Labels)
	{
		MinX = FMath::Min(MinX, L.Anchor.X);
		MaxX = FMath::Max(MaxX, L.Anchor.X);
		Mean += L.Anchor.X / Labels.size();
	}
	// Zone libre entre les deux panneaux.
	const float Lowest = bPanels ? Width * 0.235f : 10.f;
	const float Highest = bPanels ? Width * 0.73f : Width - 10.f;
	const FLinearColor Ink(0.92f, 0.95f, 0.97f), Thread(0.35f, 0.62f, 0.70f, 0.9f), Plate(0.f, 0.f, 0.f, 0.7f);
	for (int32 Side = 0; Side < 2; ++Side)
	{
		std::vector<size_t> Members;
		std::vector<double> Wanted;
		for (size_t n = 0; n < Labels.size(); ++n)
		{
			if ((Labels[n].Anchor.X < Mean) != (Side == 0)) continue;
			Members.push_back(n);
			Wanted.push_back(Labels[n].Anchor.Y - 8.0);
		}
		const std::vector<double> Rows = anatomia::StackLabels(Wanted, 22.0, 180.0, Height - 200.0);
		for (size_t k = 0; k < Members.size(); ++k)
		{
			const FLabel& L = Labels[Members[k]];
			float W = 0.f, H = 0.f;
			Hud.GetTextSize(L.Text, W, H, Font, 1.f);
			const float Ideal = Side == 0 ? static_cast<float>(MinX) - 60.f - W : static_cast<float>(MaxX) + 60.f;
			const float X = FMath::Clamp(Ideal, Lowest, FMath::Max(Lowest, Highest - W));
			const float Y = static_cast<float>(Rows[k]);
			Hud.DrawLine(static_cast<float>(L.Anchor.X), static_cast<float>(L.Anchor.Y),
				Side == 0 ? X + W + 6.f : X - 6.f, Y + H * 0.5f, Thread, 1.f);
			Hud.DrawRect(Plate, X - 5.f, Y - 2.f, W + 10.f, H + 4.f);
			Hud.DrawText(L.Text, Ink, X, Y, Font, 1.f);
		}
	}
}
