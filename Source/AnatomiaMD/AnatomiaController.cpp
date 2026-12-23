#include "AnatomiaController.h"

#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/SceneComponent.h"
#include "Engine/GameViewportClient.h"
#include "Engine/World.h"
#include "HAL/FileManager.h"
#include "InputCoreTypes.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "ProceduralMeshComponent.h"
#include "Styling/CoreStyle.h"
#include "UObject/ConstructorHelpers.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Input/SEditableTextBox.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SScrollBox.h"
#include "Widgets/Input/SSlider.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SOverlay.h"
#include "Widgets/Text/STextBlock.h"
#include "Widgets/Views/SListView.h"
#include "Widgets/Views/STableRow.h"

namespace
{
	FString DataDir() { return FPaths::ConvertRelativePathToFull(FPaths::ProjectDir() / TEXT("Data/BodyParts3D")); }
	FString Wide(const std::string& S) { return FString(UTF8_TO_TCHAR(S.c_str())); }

	std::string ReadText(const FString& Path)
	{
		TArray<uint8> Bytes;
		if (!FFileHelper::LoadFileToArray(Bytes, *Path) || Bytes.Num() == 0) return std::string();
		return std::string(reinterpret_cast<const char*>(Bytes.GetData()), Bytes.Num());
	}

	struct FLook { FLinearColor Natural; FLinearColor Teaching; float Roughness; float Specular; };

	// Couleurs approximatives et illustratives, non mesurees sur des tissus reels.
	FLook LookOf(anatomia::Category C)
	{
		using E = anatomia::Category;
		switch (C)
		{
		case E::Skin:      return { {0.50f, 0.27f, 0.18f}, {0.70f, 0.45f, 0.30f}, 0.55f, 0.35f };
		case E::Muscle:    return { {0.23f, 0.025f, 0.02f}, {0.55f, 0.06f, 0.04f}, 0.42f, 0.45f };
		case E::Bone:      return { {0.62f, 0.52f, 0.34f}, {0.80f, 0.74f, 0.55f}, 0.62f, 0.30f };
		case E::Cartilage: return { {0.48f, 0.55f, 0.55f}, {0.30f, 0.65f, 0.70f}, 0.30f, 0.50f };
		case E::Ligament:  return { {0.62f, 0.56f, 0.46f}, {0.75f, 0.75f, 0.70f}, 0.38f, 0.50f };
		case E::Artery:    return { {0.34f, 0.015f, 0.012f}, {0.80f, 0.02f, 0.02f}, 0.30f, 0.50f };
		case E::Vein:      return { {0.045f, 0.040f, 0.16f}, {0.03f, 0.12f, 0.75f}, 0.32f, 0.50f };
		case E::Nerve:     return { {0.66f, 0.50f, 0.17f}, {0.95f, 0.72f, 0.02f}, 0.48f, 0.40f };
		case E::Brain:     return { {0.46f, 0.25f, 0.22f}, {0.75f, 0.40f, 0.55f}, 0.38f, 0.50f };
		case E::Heart:     return { {0.27f, 0.035f, 0.025f}, {0.60f, 0.05f, 0.12f}, 0.30f, 0.55f };
		case E::Liver:     return { {0.13f, 0.022f, 0.012f}, {0.40f, 0.12f, 0.03f}, 0.28f, 0.55f };
		case E::Lung:      return { {0.40f, 0.17f, 0.16f}, {0.80f, 0.35f, 0.40f}, 0.52f, 0.40f };
		case E::Kidney:    return { {0.17f, 0.030f, 0.018f}, {0.55f, 0.18f, 0.05f}, 0.30f, 0.55f };
		case E::Spleen:    return { {0.12f, 0.015f, 0.045f}, {0.35f, 0.05f, 0.35f}, 0.32f, 0.50f };
		case E::Digestive: return { {0.45f, 0.19f, 0.13f}, {0.85f, 0.42f, 0.20f}, 0.34f, 0.55f };
		default:           return { {0.36f, 0.18f, 0.14f}, {0.45f, 0.45f, 0.45f}, 0.45f, 0.45f };
		}
	}

	const TCHAR* LayerName(int32 Layer)
	{
		static const TCHAR* Names[] = { TEXT("Peau"), TEXT("Muscles"), TEXT("Os, cartilages, ligaments"),
			TEXT("Artères"), TEXT("Veines"), TEXT("Nerfs et encéphale"), TEXT("Organes"), TEXT("Non classé") };
		return Names[Layer];
	}
}

AAnatomiaController::AAnatomiaController()
{
	static ConstructorHelpers::FObjectFinder<UMaterialInterface> Basic(
		TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
	BaseMaterial = Basic.Object;
	bShowMouseCursor = true;
	bAutoManageActiveCameraTarget = false;
}

void AAnatomiaController::BeginPlay()
{
	Super::BeginPlay();
	SpawnCamera();
	BuildInterface();

	FInputModeGameAndUI Mode;
	Mode.SetHideCursorDuringCapture(false);
	SetInputMode(Mode);
	if (UGameViewportClient* Viewport = GetWorld()->GetGameViewport())
	{
		Viewport->SetMouseCaptureMode(EMouseCaptureMode::NoCapture);
	}
	StartLoading();
}

void AAnatomiaController::EndPlay(const EEndPlayReason::Type Reason)
{
	UGameViewportClient* Viewport = GetWorld() ? GetWorld()->GetGameViewport() : nullptr;
	if (Viewport && Interface.IsValid())
	{
		Viewport->RemoveViewportWidgetContent(Interface.ToSharedRef());
	}
	List.Reset();
	Interface.Reset();
	Super::EndPlay(Reason);
}

void AAnatomiaController::SpawnCamera()
{
	AtlasCamera = GetWorld()->SpawnActor<ACameraActor>();
	UCameraComponent* Lens = AtlasCamera->GetCameraComponent();
	Lens->SetFieldOfView(35.f);
	Lens->bConstrainAspectRatio = false;

	// Eclairage neutre solidaire de la camera.
	const FRotator Angles[] = { FRotator(-25, -30, 0), FRotator(-5, 45, 0), FRotator(30, 160, 0) };
	const float Power[] = { 2.6f, 1.1f, 1.0f };
	for (int32 i = 0; i < 3; ++i)
	{
		UDirectionalLightComponent* Light = NewObject<UDirectionalLightComponent>(AtlasCamera);
		Light->SetMobility(EComponentMobility::Movable);
		Light->SetupAttachment(AtlasCamera->GetRootComponent());
		Light->SetRelativeRotation(Angles[i]);
		Light->SetIntensity(Power[i]);
		Light->SetCastShadows(i == 0);
		Light->ForwardShadingPriority = 3 - i;
		Light->RegisterComponent();
	}
	SetViewTarget(AtlasCamera);
	UpdateCamera(0.f);
}

void AAnatomiaController::UpdateCamera(float DeltaTime)
{
	OrbitTarget = FMath::VInterpTo(OrbitTarget, ViewTargetPoint, DeltaTime, 10.f);
	OrbitYaw = FMath::FInterpTo(OrbitYaw, ViewYaw, DeltaTime, 10.f);
	OrbitPitch = FMath::FInterpTo(OrbitPitch, ViewPitch, DeltaTime, 10.f);
	OrbitDistance = FMath::FInterpTo(OrbitDistance, ViewDistance, DeltaTime, 10.f);
	const FRotator Rotation(OrbitPitch, OrbitYaw, 0.f);
	AtlasCamera->SetActorLocationAndRotation(OrbitTarget - Rotation.Vector() * OrbitDistance, Rotation);
}

void AAnatomiaController::SetView(float Yaw, float Pitch)
{
	ViewYaw += FMath::FindDeltaAngleDegrees(ViewYaw, Yaw);
	ViewPitch = Pitch;
}

void AAnatomiaController::StartLoading()
{
	Concepts = anatomia::ParseElementParts(ReadText(DataDir() / TEXT("partof_element_parts.txt")));
	for (const anatomia::Concept& C : Concepts)
	{
		for (const std::string& E : C.elements) PartNames[E].push_back(C.name);
	}
	for (const anatomia::Concept& C : anatomia::ParseElementParts(ReadText(DataDir() / TEXT("isa_element_parts.txt"))))
	{
		for (const std::string& E : C.elements) ClassNames[E].push_back(C.name);
	}
	OpaqueMaterial = LoadObject<UMaterialInterface>(nullptr,
		TEXT("/Game/Anatomy/M_AnatomieOpaque_v1.M_AnatomieOpaque_v1"));
	GlassMaterial = LoadObject<UMaterialInterface>(nullptr,
		TEXT("/Game/Anatomy/M_AnatomieVerre_v1.M_AnatomieVerre_v1"));
	LayerState[static_cast<int32>(anatomia::Layer::Skin)] = 2;
	IFileManager::Get().FindFilesRecursive(Pending, *DataDir(), TEXT("*.obj"), true, false);
	Pending.Sort();
	if (Pending.Num() == 0)
	{
		Status = FString::Printf(TEXT("Données absentes. Lancez Tools\\telecharger_donnees.bat, puis relancez.\n%s"), *DataDir());
		return;
	}
	Body = GetWorld()->SpawnActor<AActor>();
	USceneComponent* Root = NewObject<USceneComponent>(Body);
	Body->SetRootComponent(Root);
	Root->RegisterComponent();
}

// Chargement progressif : environ 25 ms par image pour garder l'interface reactive.
void AAnatomiaController::LoadSome()
{
	const double Start = FPlatformTime::Seconds();
	while (NextFile < Pending.Num() && FPlatformTime::Seconds() - Start < 0.025)
	{
		const FString Path = Pending[NextFile++];
		const std::string Id = TCHAR_TO_UTF8(*FPaths::GetBaseFilename(Path));
		const anatomia::Mesh Source = anatomia::ParseObj(ReadText(Path));
		if (Source.indices.empty()) { ++Failed; continue; }

		const std::vector<std::string>& Names = PartNames[Id];
		const std::string Name = Names.empty() ? Id : Names.front();
		if (!Atlas.Add({Id, "", Name, Name, "BodyParts3D"})) { ++Failed; continue; }
		FAnatomyPart Part;
		Part.Id = Id;
		Part.Category = anatomia::Classify(ClassNames[Id], Names);

		TArray<FVector> Vertices, Normals;
		TArray<int32> Triangles;
		Vertices.Reserve(static_cast<int32>(Source.positions.size()));
		Normals.Reserve(static_cast<int32>(Source.normals.size()));
		for (const anatomia::Vec3& P : Source.positions) Vertices.Add(FVector(P.x, P.y, P.z));
		for (const anatomia::Vec3& N : Source.normals) Normals.Add(FVector(N.x, N.y, N.z));
		Triangles.Append(Source.indices.data(), static_cast<int32>(Source.indices.size()));

		UProceduralMeshComponent* Mesh = NewObject<UProceduralMeshComponent>(Body);
		Mesh->bUseAsyncCooking = true;
		Mesh->SetupAttachment(Body->GetRootComponent());
		Mesh->RegisterComponent();
		Mesh->CreateMeshSection_LinearColor(0, Vertices, Triangles, Normals,
			TArray<FVector2D>(), TArray<FLinearColor>(), TArray<FProcMeshTangent>(), true);
		Mesh->SetCollisionEnabled(ECollisionEnabled::QueryOnly);
		Mesh->SetCollisionResponseToAllChannels(ECR_Block);
		Mesh->SetVisibility(LayerState[static_cast<int32>(anatomia::LayerOf(Part.Category))] != 2);

		FBox Box(ForceInit);
		for (const FVector& V : Vertices) Box += V;
		Part.Center = Box.GetCenter();

		UMaterialInterface* SolidBase = OpaqueMaterial ? OpaqueMaterial.Get() : BaseMaterial.Get();
		UMaterialInterface* GlassBase = GlassMaterial ? GlassMaterial.Get() : SolidBase;
		Solid.Add(UMaterialInstanceDynamic::Create(SolidBase, this));
		Glass.Add(UMaterialInstanceDynamic::Create(GlassBase, this));

		MeshById[Id] = Meshes.Num();
		++LayerSize[static_cast<int32>(anatomia::LayerOf(Part.Category))];
		Parts.push_back(Part);
		Meshes.Add(Mesh);
		ApplyMaterial(Meshes.Num() - 1);
	}
	Status = FString::Printf(TEXT("Chargement %d / %d"), NextFile, Pending.Num());
	if (NextFile >= Pending.Num()) FinishLoading();
}

void AAnatomiaController::FinishLoading()
{
	FBox All(ForceInit);
	for (const FAnatomyPart& P : Parts) All += P.Center;
	BodyCenter = All.GetCenter();

	// Controle gauche/droite : le foie doit etre du cote droit du sujet (X < centre).
	FVector Liver = FVector::ZeroVector;
	int32 LiverCount = 0;
	for (const FAnatomyPart& P : Parts)
	{
		if (P.Category == anatomia::Category::Liver) { Liver += P.Center; ++LiverCount; }
	}
	Orientation = LiverCount == 0 ? TEXT("Orientation non contrôlée (foie introuvable)")
		: (Liver.X / LiverCount < BodyCenter.X ? TEXT("Contrôle gauche/droite (foie à droite du sujet) : conforme")
			: TEXT("ATTENTION : contrôle gauche/droite NON CONFORME"));

	Status = FString::Printf(TEXT("%d maillages chargés, %d en échec. %s. Atlas partiel, non validé médicalement.%s%s"),
		Meshes.Num(), Failed, *Orientation,
		OpaqueMaterial && GlassMaterial ? TEXT("") : TEXT("\nMatériaux avancés absents : voir le journal de l'éditeur."),
		ClassNames.empty() ? TEXT("\nClassement approximatif : relancez Tools\\telecharger_donnees.bat.") : TEXT(""));
	Filter(TEXT(""));
	Apply();
	Frame();
}

bool AAnatomiaController::IsShown(int32 Index) const
{
	const int32 Layer = static_cast<int32>(anatomia::LayerOf(Parts[Index].Category));
	return Atlas.IsVisible(Parts[Index].Id) && LayerState[Layer] != 2;
}

// Plan de coupe courant, calcule sur la boite des structures affichees.
void AAnatomiaController::ClipPlane(FVector& Normal, float& Offset) const
{
	Normal = FVector::ZeroVector;
	Offset = 100000.f;
	if (ClipAxis == 0 || !VisibleBox.IsValid) return;
	const FVector Axis = ClipAxis == 1 ? FVector(0, 0, 1) : (ClipAxis == 2 ? FVector(0, 1, 0) : FVector(1, 0, 0));
	const FVector Pivot = ClipAxis == 1 ? FVector(1, 0, 0) : FVector(0, 0, 1);
	const FVector Point = VisibleBox.GetCenter()
		+ Axis * VisibleBox.GetExtent() * ((ClipPosition - 0.5f) * 2.f);
	Normal = Axis.RotateAngleAxis((ClipTilt - 0.5f) * 180.f, Pivot);
	if (bClipFlip) Normal = -Normal;
	Offset = static_cast<float>(FVector::DotProduct(Normal, Point));
}

void AAnatomiaController::ApplyMaterial(int32 Index)
{
	const FAnatomyPart& Part = Parts[Index];
	const FLook Look = LookOf(Part.Category);
	const bool bSelected = bHighlight && Selection.count(Part.Id) > 0;
	UMaterialInstanceDynamic* Material = Part.bGhost ? Glass[Index] : Solid[Index];

	FLinearColor Color = bNaturalColors ? Look.Natural : Look.Teaching;
	if (!OpaqueMaterial && bSelected) Color = FLinearColor(0.02f, 0.60f, 0.75f);

	FVector Normal;
	float Offset = 0.f;
	ClipPlane(Normal, Offset);
	Material->SetVectorParameterValue(TEXT("Color"), Color);
	Material->SetScalarParameterValue(TEXT("Highlight"), bSelected ? 0.45f : 0.f);
	Material->SetScalarParameterValue(TEXT("Roughness"), Look.Roughness);
	Material->SetScalarParameterValue(TEXT("Specular"), Look.Specular);
	Material->SetVectorParameterValue(TEXT("ClipNormal"), FLinearColor(
		static_cast<float>(Normal.X), static_cast<float>(Normal.Y), static_cast<float>(Normal.Z), 0.f));
	Material->SetScalarParameterValue(TEXT("ClipOffset"), Offset);
	Meshes[Index]->SetMaterial(0, Material);
}

void AAnatomiaController::Apply()
{
	VisibleBox = FBox(ForceInit);
	for (int32 i = 0; i < Meshes.Num(); ++i)
	{
		FAnatomyPart& Part = Parts[i];
		const bool bShown = IsShown(i);
		const int32 Layer = static_cast<int32>(anatomia::LayerOf(Part.Category));
		Part.bGhost = GlassMaterial && (LayerState[Layer] == 1
			|| (bGhostOthers && !Selection.empty() && !Selection.count(Part.Id)));
		Meshes[i]->SetRelativeLocation((Part.Center - BodyCenter) * (Explode * 1.5f));
		Meshes[i]->SetVisibility(bShown);
		// Le clic traverse les structures translucides.
		Meshes[i]->SetCollisionEnabled(bShown && !Part.bGhost
			? ECollisionEnabled::QueryOnly : ECollisionEnabled::NoCollision);
		if (bShown) VisibleBox += Meshes[i]->Bounds.GetBox();
	}
	for (int32 i = 0; i < Meshes.Num(); ++i) ApplyMaterial(i);
}

std::vector<std::string> AAnatomiaController::SelectedLoaded() const
{
	std::vector<std::string> Out;
	for (const std::string& Id : Selection) if (MeshById.count(Id)) Out.push_back(Id);
	return Out;
}

void AAnatomiaController::Select(const std::set<std::string>& Elements, const FString& Title, const FString& ConceptId)
{
	Selection = Elements;
	bHighlight = true;
	Card.Reset();
	if (!Elements.empty())
	{
		// Niveaux superieurs et systemes, tels que definis par l'arbre PART-OF.
		std::set<std::string> Level = Elements;
		FString Parents;
		for (int32 n = 0; n < 4; ++n)
		{
			const int32 i = anatomia::Broader(Concepts, Level);
			if (i < 0) break;
			Parents += TEXT("\n  ") + Wide(Concepts[i].name);
			Level = Concepts[i].elements;
		}
		FString Systems;
		for (const anatomia::Concept& C : Concepts)
		{
			if (anatomia::HasWord(C.name, "system") && C.elements.size() >= Elements.size()
				&& std::includes(C.elements.begin(), C.elements.end(), Elements.begin(), Elements.end()))
			{
				Systems += TEXT("\n  ") + Wide(C.name);
			}
		}
		FString Layer = TEXT("plusieurs");
		int32 First = -1;
		bool bMixed = false;
		for (const std::string& E : Elements)
		{
			if (!MeshById.count(E)) continue;
			const int32 L = static_cast<int32>(anatomia::LayerOf(Parts[MeshById.at(E)].Category));
			bMixed |= First >= 0 && L != First;
			First = L;
		}
		if (First >= 0 && !bMixed) Layer = LayerName(First);
		Card = Title + TEXT("\n\nNom français officiel : non disponible")
			+ TEXT("\nIdentifiant : ") + ConceptId
			+ FString::Printf(TEXT("\nMaillages : %d"), static_cast<int32>(Elements.size()))
			+ TEXT("\nCouche (classement automatique) : ") + Layer
			+ (Parents.IsEmpty() ? FString() : TEXT("\n\nFait partie de :") + Parents)
			+ (Systems.IsEmpty() ? FString() : TEXT("\n\nSystèmes :") + Systems)
			+ TEXT("\n\nSource : BodyParts3D 4.0\nLicence : CC BY 4.0\nRelecture anatomique : aucune");
	}
	Apply();
}

void AAnatomiaController::SelectBroader()
{
	const int32 i = anatomia::Broader(Concepts, Selection);
	if (i >= 0) Select(Concepts[i].elements, Wide(Concepts[i].name), Wide(Concepts[i].id));
}

void AAnatomiaController::Isolate()
{
	const std::vector<std::string> Ids = SelectedLoaded();
	if (Ids.empty()) return;
	// Une structure isolee doit etre visible meme si sa couche etait masquee.
	for (const std::string& Id : Ids)
	{
		LayerState[static_cast<int32>(anatomia::LayerOf(Parts[MeshById.at(Id)].Category))] = 0;
	}
	Atlas.IsolateMany(Ids);
	bHighlight = false;
	Apply();
	Frame();
}

void AAnatomiaController::HideSelection()
{
	Atlas.HideMany(SelectedLoaded());
	Apply();
}

void AAnatomiaController::ResetAll()
{
	Atlas.ShowAll();
	for (int32 i = 0; i < LayerCount; ++i) LayerState[i] = 0;
	LayerState[static_cast<int32>(anatomia::Layer::Skin)] = 2;
	bGhostOthers = false;
	ClipAxis = 0;
	ClipPosition = 0.5f;
	ClipTilt = 0.5f;
	bClipFlip = false;
	Explode = 0.f;
	Select({}, FString(), FString());
	Frame();
	SetView(-90.f, 0.f);
}

void AAnatomiaController::CycleLayer(int32 Layer)
{
	LayerState[Layer] = (LayerState[Layer] + 1) % 3;
	Apply();
}

void AAnatomiaController::Pick()
{
	FVector Origin, Direction;
	if (!DeprojectMousePositionToWorld(Origin, Direction)) return;
	const FVector End = Origin + Direction * 100000.f;
	anatomia::Vec3 A{Origin.X, Origin.Y, Origin.Z}, B{End.X, End.Y, End.Z};
	FVector Normal;
	float Offset = 0.f;
	ClipPlane(Normal, Offset);
	// Ignore la partie retiree par la coupe.
	if (ClipAxis != 0 && !anatomia::ClipSegment(A, B, {Normal.X, Normal.Y, Normal.Z}, Offset)) return;

	FHitResult Hit;
	FCollisionQueryParams Params;
	Params.bTraceComplex = true;
	if (!GetWorld()->LineTraceSingleByChannel(Hit, FVector(A.x, A.y, A.z), FVector(B.x, B.y, B.z),
		ECC_Visibility, Params))
	{
		Select({}, FString(), FString());
		return;
	}
	const int32 Index = Meshes.IndexOfByKey(Hit.GetComponent());
	if (Index == INDEX_NONE) return;
	const std::string Id = Parts[Index].Id;
	for (const anatomia::Concept& C : Concepts)
	{
		if (C.elements.count(Id))
		{
			Select({Id}, Wide(C.name), Wide(C.id) + TEXT(" / ") + Wide(Id));
			return;
		}
	}
	Select({Id}, Wide(Id), Wide(Id));
}

void AAnatomiaController::Frame()
{
	FBox Box(ForceInit);
	for (int32 i = 0; i < Meshes.Num(); ++i)
	{
		const bool bWanted = Selection.empty() || Selection.count(Parts[i].Id);
		if (bWanted && IsShown(i)) Box += Meshes[i]->Bounds.GetBox();
	}
	if (!Box.IsValid) return;
	ViewTargetPoint = Box.GetCenter();
	ViewDistance = FMath::Max(10.f, static_cast<float>(Box.GetExtent().Size()) * 3.2f);
}

void AAnatomiaController::Filter(const FString& Query)
{
	const std::string Q = TCHAR_TO_UTF8(*Query);
	Results.Reset();
	for (int32 i = static_cast<int32>(Concepts.size()) - 1; i >= 0 && Results.Num() < 300; --i)
	{
		bool bLoaded = false;
		for (const std::string& E : Concepts[i].elements) if (MeshById.count(E)) { bLoaded = true; break; }
		if (bLoaded && anatomia::MatchesQuery(Concepts[i].name, Q)) Results.Add(MakeShared<int32>(i));
	}
	if (List.IsValid()) List->RequestListRefresh();
}

void AAnatomiaController::PlayerTick(float DeltaTime)
{
	Super::PlayerTick(DeltaTime);
	if (NextFile < Pending.Num()) LoadSome();

	float X = 0.f, Y = 0.f;
	const bool bOnView = GetMousePosition(X, Y);
	const FVector2D Mouse(X, Y);
	const bool bLeft = IsInputKeyDown(EKeys::LeftMouseButton);
	const bool bRight = IsInputKeyDown(EKeys::RightMouseButton);

	if (bOnView && (WasInputKeyJustPressed(EKeys::LeftMouseButton) || WasInputKeyJustPressed(EKeys::RightMouseButton)))
	{
		bDragging = true;
		DragLength = 0.f;
		LastMouse = Mouse;
	}
	if (bDragging && bOnView)
	{
		const FVector2D Delta = Mouse - LastMouse;
		DragLength += static_cast<float>(Delta.Size());
		if (bLeft)
		{
			ViewYaw += static_cast<float>(Delta.X) * 0.35f;
			ViewPitch = FMath::Clamp(ViewPitch - static_cast<float>(Delta.Y) * 0.35f, -89.f, 89.f);
		}
		else if (bRight)
		{
			const FRotationMatrix Axes(FRotator(OrbitPitch, OrbitYaw, 0.f));
			const float Scale = OrbitDistance * 0.0008f;
			ViewTargetPoint += (-Axes.GetUnitAxis(EAxis::Y) * Delta.X + Axes.GetUnitAxis(EAxis::Z) * Delta.Y) * Scale;
		}
		LastMouse = Mouse;
	}
	if (WasInputKeyJustReleased(EKeys::LeftMouseButton) && bDragging && DragLength < 5.f) Pick();
	if (!bLeft && !bRight) bDragging = false;

	if (WasInputKeyJustPressed(EKeys::MouseScrollUp)) ViewDistance = FMath::Max(5.f, ViewDistance * 0.85f);
	if (WasInputKeyJustPressed(EKeys::MouseScrollDown)) ViewDistance = FMath::Min(2000.f, ViewDistance * 1.18f);
	if (WasInputKeyJustPressed(EKeys::F)) Frame();
	if (WasInputKeyJustPressed(EKeys::H)) HideSelection();
	if (WasInputKeyJustPressed(EKeys::I)) Isolate();
	UpdateCamera(DeltaTime);
}

void AAnatomiaController::BuildInterface()
{
	UGameViewportClient* Viewport = GetWorld()->GetGameViewport();
	if (!Viewport) return;

	const FSlateBrush* White = FCoreStyle::Get().GetBrush("WhiteBrush");
	const FLinearColor Panel(0.012f, 0.014f, 0.017f, 0.96f);
	const FSlateFontInfo Small = FCoreStyle::GetDefaultFontStyle("Regular", 10);
	const FSlateFontInfo Heading = FCoreStyle::GetDefaultFontStyle("Bold", 11);
	const FSlateFontInfo Title = FCoreStyle::GetDefaultFontStyle("Bold", 15);
	const FLinearColor Accent(0.05f, 0.65f, 0.80f);

	auto Button = [Small](TFunction<FString()> Label, TFunction<void()> Action)
	{
		return SNew(SButton)
			.IsFocusable(false)
			.OnClicked_Lambda([Action]() { Action(); return FReply::Handled(); })
			[ SNew(STextBlock).Font(Small).Text_Lambda([Label]() { return FText::FromString(Label()); }) ];
	};
	auto Fixed = [&Button](const TCHAR* Label, TFunction<void()> Action)
	{
		const FString Text(Label);
		return Button([Text]() { return Text; }, Action);
	};
	auto Head = [Heading, Accent](const TCHAR* Label)
	{
		return SNew(STextBlock).Font(Heading).ColorAndOpacity(FSlateColor(Accent)).Text(FText::FromString(Label));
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
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 8)
		[
			SNew(SEditableTextBox)
			.HintText(FText::FromString(TEXT("Rechercher : cœur, foie, heart...")))
			.OnTextChanged_Lambda([this](const FText& Text) { Filter(Text.ToString()); })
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
				if (!Item.IsValid() || Info == ESelectInfo::Direct) return;
				const anatomia::Concept& C = Concepts[*Item];
				Select(C.elements, Wide(C.name), Wide(C.id));
			})
		]
	];

	TSharedRef<SScrollBox> Tools = SNew(SScrollBox);
	auto Add = [&Tools](TSharedRef<SWidget> Widget, float Top = 0.f)
	{
		Tools->AddSlot().Padding(0, Top, 4, 0)[ Widget ];
	};

	Add(SNew(STextBlock).Font(Small).AutoWrapText(true).Text_Lambda([this]()
		{ return FText::FromString(Card.IsEmpty() ? FString(TEXT("Cliquez sur une structure.")) : Card); }));

	Add(Head(TEXT("SÉLECTION")), 12);
	Add(Pair(Fixed(TEXT("Isoler (I)"), [this]() { Isolate(); }), Fixed(TEXT("Masquer (H)"), [this]() { HideSelection(); })));
	Add(Pair(Fixed(TEXT("Niveau supérieur"), [this]() { SelectBroader(); }), Fixed(TEXT("Recadrer (F)"), [this]() { Frame(); })));
	Add(Button([this]() { return FString(bGhostOthers ? TEXT("Contexte translucide : OUI") : TEXT("Contexte translucide : non")); },
		[this]() { bGhostOthers = !bGhostOthers; Apply(); }));
	Add(Pair(Fixed(TEXT("Annuler"), [this]() { Atlas.Undo(); Apply(); }), Fixed(TEXT("Rétablir"), [this]() { Atlas.Redo(); Apply(); })));
	Add(Fixed(TEXT("Tout réinitialiser"), [this]() { ResetAll(); }));

	Add(Head(TEXT("COUCHES (clic : visible / translucide / masqué)")), 12);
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
	Add(Button([this]()
		{
			static const TCHAR* Names[] = { TEXT("aucune"), TEXT("axiale"), TEXT("coronale"), TEXT("sagittale") };
			return FString::Printf(TEXT("Coupe active : %s (retirer)"), Names[ClipAxis]);
		},
		[this]() { ClipAxis = 0; Apply(); }));
	auto Slider = [this](float AAnatomiaController::* Member)
	{
		return SNew(SSlider)
			.IsFocusable(false)
			.Value_Lambda([this, Member]() { return this->*Member; })
			.OnValueChanged_Lambda([this, Member](float Value) { this->*Member = Value; Apply(); });
	};
	Add(SNew(STextBlock).Font(Small).Text(FText::FromString(TEXT("Position du plan"))), 4);
	Add(Slider(&AAnatomiaController::ClipPosition));
	Add(SNew(STextBlock).Font(Small).Text(FText::FromString(TEXT("Inclinaison (coupe oblique)"))), 4);
	Add(Slider(&AAnatomiaController::ClipTilt));

	Add(Head(TEXT("VUE ÉCLATÉE (schématique)")), 12);
	Add(Slider(&AAnatomiaController::Explode));

	Add(Head(TEXT("CAMÉRA")), 12);
	Add(Pair(Fixed(TEXT("Face"), [this]() { SetView(-90.f, 0.f); }), Fixed(TEXT("Dos"), [this]() { SetView(90.f, 0.f); })));
	Add(Pair(Fixed(TEXT("Profil droit"), [this]() { SetView(0.f, 0.f); }), Fixed(TEXT("Profil gauche"), [this]() { SetView(180.f, 0.f); })));
	Add(Pair(Fixed(TEXT("Dessus"), [this]() { SetView(-90.f, -89.f); }),
		Fixed(TEXT("Capture PNG"), [this]() { ConsoleCommand(TEXT("HighResShot 2")); })));

	Add(Head(TEXT("AFFICHAGE")), 12);
	Add(Button([this]() { return FString(bNaturalColors ? TEXT("Couleurs : approximatives naturelles") : TEXT("Couleurs : pédagogiques")); },
		[this]() { bNaturalColors = !bNaturalColors; Apply(); }));
	Add(SNew(STextBlock).Font(Small).AutoWrapText(true)
		.Text(FText::FromString(TEXT("BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International. Couleurs et grain illustratifs."))), 12);

	TSharedRef<SWidget> Right = SNew(SBorder).BorderImage(White).BorderBackgroundColor(Panel).Padding(10)
	[ Tools ];

	Interface = SNew(SOverlay)
		+ SOverlay::Slot().HAlign(HAlign_Left)[ SNew(SBox).WidthOverride(300.f)[ Left ] ]
		+ SOverlay::Slot().HAlign(HAlign_Right)[ SNew(SBox).WidthOverride(330.f)[ Right ] ]
		+ SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Bottom).Padding(310, 0, 340, 10)
		[
			SNew(STextBlock).Font(Small).AutoWrapText(true).Justification(ETextJustify::Center)
			.Text_Lambda([this]() { return FText::FromString(Status); })
		];
	Viewport->AddViewportWidgetContent(Interface.ToSharedRef(), 10);
}
