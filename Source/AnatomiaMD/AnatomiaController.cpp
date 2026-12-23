#include "AnatomiaController.h"
#include "AnatomiaShared.h"

#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/GameViewportClient.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "Framework/Application/SlateApplication.h"
#include "InputCoreTypes.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "ProceduralMeshComponent.h"
#include "UObject/ConstructorHelpers.h"
#include "Widgets/SWidget.h"
#include "Widgets/Views/SListView.h"

using namespace AnatomiaUtil;

namespace
{
	struct FLook { FLinearColor Natural; FLinearColor Teaching; float Roughness; float Specular; };

	// Couleurs approximatives et illustratives, non mesurees sur des tissus reels.
	FLook LookOf(anatomia::Category C)
	{
		using E = anatomia::Category;
		switch (C)
		{
		case E::Skin:      return { {0.50f, 0.27f, 0.18f}, {0.70f, 0.45f, 0.30f}, 0.55f, 0.35f };
		case E::Muscle:    return { {0.19f, 0.022f, 0.016f}, {0.55f, 0.06f, 0.04f}, 0.55f, 0.32f };
		case E::Bone:      return { {0.62f, 0.52f, 0.34f}, {0.80f, 0.74f, 0.55f}, 0.62f, 0.30f };
		case E::Cartilage: return { {0.48f, 0.55f, 0.55f}, {0.30f, 0.65f, 0.70f}, 0.30f, 0.50f };
		case E::Ligament:  return { {0.62f, 0.56f, 0.46f}, {0.75f, 0.75f, 0.70f}, 0.38f, 0.50f };
		case E::Artery:    return { {0.28f, 0.012f, 0.010f}, {0.80f, 0.02f, 0.02f}, 0.46f, 0.32f };
		case E::Vein:      return { {0.045f, 0.040f, 0.16f}, {0.03f, 0.12f, 0.75f}, 0.48f, 0.32f };
		case E::Nerve:     return { {0.66f, 0.50f, 0.17f}, {0.95f, 0.72f, 0.02f}, 0.48f, 0.40f };
		case E::Brain:     return { {0.46f, 0.25f, 0.22f}, {0.75f, 0.40f, 0.55f}, 0.52f, 0.33f };
		case E::Heart:     return { {0.19f, 0.024f, 0.018f}, {0.60f, 0.05f, 0.12f}, 0.50f, 0.34f };
		case E::Liver:     return { {0.13f, 0.022f, 0.012f}, {0.40f, 0.12f, 0.03f}, 0.45f, 0.36f };
		case E::Lung:      return { {0.40f, 0.17f, 0.16f}, {0.80f, 0.35f, 0.40f}, 0.52f, 0.40f };
		case E::Kidney:    return { {0.17f, 0.030f, 0.018f}, {0.55f, 0.18f, 0.05f}, 0.48f, 0.34f };
		case E::Spleen:    return { {0.12f, 0.015f, 0.045f}, {0.35f, 0.05f, 0.35f}, 0.32f, 0.50f };
		case E::Digestive: return { {0.45f, 0.19f, 0.13f}, {0.85f, 0.42f, 0.20f}, 0.50f, 0.34f };
		default:           return { {0.36f, 0.18f, 0.14f}, {0.45f, 0.45f, 0.45f}, 0.45f, 0.45f };
		}
	}


	void BuildSection(UProceduralMeshComponent* Mesh, int32 SectionIndex, const anatomia::Mesh& Data, bool bCollision)
	{
		TArray<FVector> Vertices, Normals;
		TArray<int32> Triangles;
		Vertices.Reserve(static_cast<int32>(Data.positions.size()));
		Normals.Reserve(static_cast<int32>(Data.normals.size()));
		for (const anatomia::Vec3& P : Data.positions) Vertices.Add(FVector(P.x, P.y, P.z));
		for (const anatomia::Vec3& N : Data.normals) Normals.Add(FVector(N.x, N.y, N.z));
		Triangles.Append(Data.indices.data(), static_cast<int32>(Data.indices.size()));
		Mesh->CreateMeshSection_LinearColor(SectionIndex, Vertices, Triangles, Normals,
			TArray<FVector2D>(), TArray<FLinearColor>(), TArray<FProcMeshTangent>(), bCollision);
	}
}

AAnatomiaController::AAnatomiaController()
{
	static ConstructorHelpers::FObjectFinder<UMaterialInterface> Basic(
		TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
	static ConstructorHelpers::FObjectFinder<UStaticMesh> Sphere(TEXT("/Engine/BasicShapes/Sphere.Sphere"));
	BaseMaterial = Basic.Object;
	SphereMesh = Sphere.Object;
	bShowMouseCursor = true;
	bAutoManageActiveCameraTarget = false;
}

void AAnatomiaController::BeginPlay()
{
	Super::BeginPlay();
	OpaqueMaterial = LoadObject<UMaterialInterface>(nullptr,
		TEXT("/Game/Anatomy/M_AnatomieOpaque_v3.M_AnatomieOpaque_v3"));
	GlassMaterial = LoadObject<UMaterialInterface>(nullptr,
		TEXT("/Game/Anatomy/M_AnatomieVerre_v3.M_AnatomieVerre_v3"));
	SpawnCamera();
	SpawnBackdrop();
	LoadTexts();

	FInputModeGameAndUI Mode;
	Mode.SetHideCursorDuringCapture(false);
	SetInputMode(Mode);
	if (UGameViewportClient* Viewport = GetWorld()->GetGameViewport())
	{
		Viewport->SetMouseCaptureMode(EMouseCaptureMode::NoCapture);
	}
	// Apres le mode de saisie, pour que la surface 3D garde le clavier.
	BuildInterface();
	StartLoading();
}

void AAnatomiaController::LoadTexts()
{
	const FString Folder = FPaths::ProjectContentDir() / TEXT("Lexique");
	Translations.Load(ReadText(Folder / TEXT("noms_fr.tsv")));
	Facts = anatomia::ParseCards(ReadText(Folder / TEXT("fiches_fr.txt")));
	Tours = anatomia::ParseTours(ReadText(Folder / TEXT("visites_fr.txt")));
}

FString AAnatomiaController::Display(const std::string& English) const
{
	const std::string Local = Translations.Translate(English);
	FString Out = Wide(Local.empty() ? English : Local);
	if (Out.Len() > 0) Out[0] = FChar::ToUpper(Out[0]);
	return Out;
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
	ViewSurface.Reset();
	Super::EndPlay(Reason);
}

void AAnatomiaController::SpawnCamera()
{
	AtlasCamera = GetWorld()->SpawnActor<ACameraActor>();
	UCameraComponent* Lens = AtlasCamera->GetCameraComponent();
	Lens->SetFieldOfView(35.f);
	Lens->bConstrainAspectRatio = false;
	// Occlusion ambiante courte pour detacher les reliefs, leger vignettage, sans halo.
	FPostProcessSettings& Post = Lens->PostProcessSettings;
	Post.bOverride_AmbientOcclusionIntensity = true;
	Post.AmbientOcclusionIntensity = 0.75f;
	Post.bOverride_AmbientOcclusionRadius = true;
	Post.AmbientOcclusionRadius = 9.f;
	Post.bOverride_VignetteIntensity = true;
	Post.VignetteIntensity = 0.28f;
	Post.bOverride_BloomIntensity = true;
	Post.BloomIntensity = 0.f;

	// Lumieres solidaires de la camera.
	for (int32 i = 0; i < 3; ++i)
	{
		UDirectionalLightComponent* Light = NewObject<UDirectionalLightComponent>(AtlasCamera);
		Light->SetMobility(EComponentMobility::Movable);
		Light->SetupAttachment(AtlasCamera->GetRootComponent());
		Light->ForwardShadingPriority = 3 - i;
		Light->RegisterComponent();
		Lights.Add(Light);
	}
	ApplyLighting();
	SetViewTarget(AtlasCamera);
	UpdateCamera(0.f);
}

// Fond graphite degrade, si le materiau a ete cree.
void AAnatomiaController::SpawnBackdrop()
{
	UMaterialInterface* Material = LoadObject<UMaterialInterface>(nullptr,
		TEXT("/Game/Anatomy/M_AnatomieFond_v3.M_AnatomieFond_v3"));
	if (!Material || !SphereMesh) return;
	AActor* Backdrop = GetWorld()->SpawnActor<AActor>();
	UStaticMeshComponent* Dome = NewObject<UStaticMeshComponent>(Backdrop);
	Backdrop->SetRootComponent(Dome);
	Dome->SetMobility(EComponentMobility::Movable);
	Dome->SetStaticMesh(SphereMesh);
	Dome->SetMaterial(0, Material);
	Dome->SetCastShadow(false);
	Dome->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Dome->SetWorldScale3D(FVector(200.f));
	Dome->RegisterComponent();
}

void AAnatomiaController::UpdateCamera(float DeltaTime)
{
	OrbitTarget = FMath::VInterpTo(OrbitTarget, ViewTargetPoint, DeltaTime, 16.f);
	OrbitYaw = FMath::FInterpTo(OrbitYaw, ViewYaw, DeltaTime, 18.f);
	OrbitPitch = FMath::FInterpTo(OrbitPitch, ViewPitch, DeltaTime, 18.f);
	OrbitDistance = FMath::FInterpTo(OrbitDistance, ViewDistance, DeltaTime, 14.f);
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

		UProceduralMeshComponent* Mesh = NewObject<UProceduralMeshComponent>(Body);
		Mesh->bUseAsyncCooking = true;
		Mesh->SetupAttachment(Body->GetRootComponent());
		Mesh->RegisterComponent();
		// Section 0 : geometrie d'origine, seule a recevoir le clic et les mesures.
		BuildSection(Mesh, 0, Source, true);
		Mesh->SetCollisionEnabled(ECollisionEnabled::QueryOnly);
		Mesh->SetCollisionResponseToAllChannels(ECR_Block);
		Mesh->SetVisibility(LayerState[static_cast<int32>(anatomia::LayerOf(Part.Category))] != 2);

		FBox Box(ForceInit);
		for (const anatomia::Vec3& V : Source.positions) Box += FVector(V.x, V.y, V.z);
		Part.Center = Box.GetCenter();
		Part.Half = Box.GetExtent();
		Part.Path = Path;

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

	Markers = anatomia::ParseMarkers(ReadText(SaveDir() / TEXT("reperes.txt")));
	Status = FString::Printf(TEXT("%d maillages chargés, %d en échec. %s. Atlas partiel, non validé médicalement.%s%s"),
		Meshes.Num(), Failed, *Orientation,
		OpaqueMaterial && GlassMaterial ? TEXT("") : TEXT("\nMatériaux avancés absents : voir le journal de l'éditeur."),
		ClassNames.empty() ? TEXT("\nClassement approximatif : relancez Tools\\telecharger_donnees.bat.") : TEXT(""));
	PrepareAnimations();
	Filter(SearchText);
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
	Material->SetScalarParameterValue(TEXT("Highlight"), bSelected ? 0.4f : (Index == Hovered ? 0.18f : 0.f));
	Material->SetScalarParameterValue(TEXT("SectionOn"), ClipAxis != 0 && bSectionFill ? 1.f : 0.f);
	Material->SetScalarParameterValue(TEXT("Roughness"), Look.Roughness);
	Material->SetScalarParameterValue(TEXT("Specular"), Look.Specular);
	Material->SetVectorParameterValue(TEXT("ClipNormal"), FLinearColor(
		static_cast<float>(Normal.X), static_cast<float>(Normal.Y), static_cast<float>(Normal.Z), 0.f));
	Material->SetScalarParameterValue(TEXT("ClipOffset"), Offset);
	Meshes[Index]->SetMaterial(0, Material);
	Meshes[Index]->SetMaterial(1, Material);
}

// Positions de la vue eclatee, recalculees seulement quand les pieces affichees changent.
void AAnatomiaController::UpdateLayout()
{
	std::vector<int32> Shown;
	if (Explode > 0.f)
	{
		for (int32 i = 0; i < Meshes.Num(); ++i) if (IsShown(i)) Shown.push_back(i);
	}
	if (Shown != LayoutParts)
	{
		LayoutParts = Shown;
		LayoutOffsets.assign(Meshes.Num(), FVector::ZeroVector);
		bColumns = Shown.size() > 150;
		if (bColumns)
		{
			// Beaucoup de pieces : une colonne par couche.
			FBox All(ForceInit);
			std::vector<int> PartLayers;
			for (const int32 i : Shown)
			{
				All += Parts[i].Center - Parts[i].Half;
				All += Parts[i].Center + Parts[i].Half;
				PartLayers.push_back(static_cast<int>(anatomia::LayerOf(Parts[i].Category)));
			}
			const std::vector<double> X = anatomia::ColumnOffsets(PartLayers, All.GetSize().X * 1.05);
			for (size_t n = 0; n < Shown.size(); ++n) LayoutOffsets[Shown[n]] = FVector(X[n], 0, 0);
		}
		else
		{
			std::vector<anatomia::Box3> Boxes;
			for (const int32 i : Shown)
			{
				const FVector& C = Parts[i].Center;
				const FVector& H = Parts[i].Half;
				Boxes.push_back({{C.X, C.Y, C.Z}, {H.X, H.Y, H.Z}});
			}
			const std::vector<anatomia::Vec3> Moves = anatomia::SeparationOffsets(Boxes);
			for (size_t n = 0; n < Shown.size(); ++n)
			{
				LayoutOffsets[Shown[n]] = FVector(Moves[n].x, Moves[n].y, Moves[n].z);
			}
		}
	}
	for (int32 i = 0; i < Meshes.Num(); ++i) Meshes[i]->SetRelativeLocation(PartOffset(i));
}

void AAnatomiaController::SetExplode(float Value)
{
	Explode = Value;
	MeasurePoints.Reset();
	Apply();
	FrameVisible();
}

void AAnatomiaController::FrameVisible()
{
	if (!VisibleBox.IsValid) return;
	ViewTargetPoint = VisibleBox.GetCenter();
	ViewDistance = FMath::Max(10.f, static_cast<float>(VisibleBox.GetExtent().Size()) * 2.8f);
}

void AAnatomiaController::Apply()
{
	UpdateLayout();
	VisibleBox = FBox(ForceInit);
	for (int32 i = 0; i < Meshes.Num(); ++i)
	{
		FAnatomyPart& Part = Parts[i];
		const bool bShown = IsShown(i);
		const int32 Layer = static_cast<int32>(anatomia::LayerOf(Part.Category));
		Part.bGhost = GlassMaterial && (LayerState[Layer] == 1
			|| (bGhostOthers && !Selection.empty() && !Selection.count(Part.Id)));
		Meshes[i]->SetVisibility(bShown);
		// Le clic traverse les structures translucides.
		Meshes[i]->SetCollisionEnabled(bShown && !Part.bGhost
			? ECollisionEnabled::QueryOnly : ECollisionEnabled::NoCollision);
		if (bShown) VisibleBox += Meshes[i]->Bounds.GetBox();
	}
	for (int32 i = 0; i < Meshes.Num(); ++i) ApplyMaterial(i);
	UpdateDetail();
}

// Le lissage n'est applique qu'aux vues rapprochees : au plus 300 pieces affichees.
void AAnatomiaController::UpdateDetail()
{
	int32 ShownCount = 0;
	for (int32 i = 0; i < Meshes.Num(); ++i) if (IsShown(i)) ++ShownCount;
	bDetail = bSmooth && ShownCount <= 300;
	RefineQueue.clear();
	for (int32 i = 0; i < Meshes.Num(); ++i)
	{
		if (bDetail && IsShown(i) && !Parts[i].bRefined) RefineQueue.push_back(i);
		ShowSection(i);
	}
}

void AAnatomiaController::ShowSection(int32 Index)
{
	const bool bFine = bDetail && Parts[Index].bRefined;
	Meshes[Index]->SetMeshSectionVisible(0, !bFine);
	Meshes[Index]->SetMeshSectionVisible(1, bFine);
}

// Affinage progressif : environ 12 ms par image.
void AAnatomiaController::RefineSome()
{
	const double Start = FPlatformTime::Seconds();
	while (!RefineQueue.empty() && FPlatformTime::Seconds() - Start < 0.012)
	{
		const int32 i = RefineQueue.back();
		RefineQueue.pop_back();
		if (Parts[i].bRefined) continue;
		const anatomia::Mesh Source = anatomia::ParseObj(ReadText(Parts[i].Path));
		if (Source.indices.empty()) continue;
		BuildSection(Meshes[i], 1, anatomia::Refine(Source), false);
		Parts[i].bRefined = true;
		ApplyMaterial(i);
		ShowSection(i);
	}
}

std::vector<std::string> AAnatomiaController::SelectedLoaded() const
{
	std::vector<std::string> Out;
	for (const std::string& Id : Selection) if (MeshById.count(Id)) Out.push_back(Id);
	return Out;
}

void AAnatomiaController::Select(const std::set<std::string>& Elements, const std::string& Name, const FString& ConceptId)
{
	Selection = Elements;
	bHighlight = true;
	TitleText.Reset();
	SubtitleText.Reset();
	FactText.Reset();
	DetailText.Reset();
	if (!Elements.empty())
	{
		TitleText = Display(Name);
		if (!Translations.Translate(Name).empty()) SubtitleText = Wide(Name);
		auto Found = Facts.find(Name);
		if (Found == Facts.end()) Found = Facts.find(anatomia::Lexicon::Key(Name));
		if (Found != Facts.end()) FactText = Wide(Found->second);

		// Niveaux superieurs et systemes, tels que definis par l'arbre PART-OF.
		std::set<std::string> Level = Elements;
		FString Parents;
		for (int32 n = 0; n < 4; ++n)
		{
			const int32 i = anatomia::Broader(Concepts, Level);
			if (i < 0) break;
			Parents += TEXT("\n  ") + Display(Concepts[i].name);
			Level = Concepts[i].elements;
		}
		FString Systems;
		for (const anatomia::Concept& C : Concepts)
		{
			if (anatomia::HasWord(C.name, "system") && C.elements.size() >= Elements.size()
				&& std::includes(C.elements.begin(), C.elements.end(), Elements.begin(), Elements.end()))
			{
				Systems += TEXT("\n  ") + Display(C.name);
			}
		}
		FString LayerText = TEXT("plusieurs");
		int32 First = -1;
		bool bMixed = false;
		for (const std::string& E : Elements)
		{
			if (!MeshById.count(E)) continue;
			const int32 L = static_cast<int32>(anatomia::LayerOf(Parts[MeshById.at(E)].Category));
			bMixed |= First >= 0 && L != First;
			First = L;
		}
		if (First >= 0 && !bMixed) LayerText = LayerName(First);
		DetailText = TEXT("Identifiant : ") + ConceptId
			+ FString::Printf(TEXT("\nMaillages : %d"), static_cast<int32>(Elements.size()))
			+ TEXT("\nCouche (classement automatique) : ") + LayerText
			+ (Parents.IsEmpty() ? FString() : TEXT("\n\nFait partie de :") + Parents)
			+ (Systems.IsEmpty() ? FString() : TEXT("\n\nSystèmes :") + Systems)
			+ TEXT("\n\nGéométrie : BodyParts3D 4.0, CC BY 4.0\nNoms français : traduction non validée\nRelecture anatomique : aucune");
	}
	Apply();
}

void AAnatomiaController::SelectBroader()
{
	const int32 i = anatomia::Broader(Concepts, Selection);
	if (i >= 0) Select(Concepts[i].elements, Concepts[i].name, Wide(Concepts[i].id));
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
	StopQuiz();
	MeasurePoints.Reset();
	ClickMode = EAnatomiaClick::Select;
	bTurntable = false;
	bBeat = false;
	bBreathe = false;
	TourIndex = INDEX_NONE;
	StepIndex = 0;
	bTourPlay = false;
	RestPose();
	Select({}, std::string(), FString());
	Frame();
	SetView(-90.f, 0.f);
}

void AAnatomiaController::CycleLayer(int32 Layer)
{
	LayerState[Layer] = (LayerState[Layer] + 1) % 3;
	Apply();
}

// Structure sous le curseur, en ignorant la partie retiree par la coupe.
bool AAnatomiaController::TraceMesh(int32& Index, FVector& Point) const
{
	FVector Origin, Direction;
	if (!DeprojectScreenPositionToWorld(static_cast<float>(MousePixel.X), static_cast<float>(MousePixel.Y),
		Origin, Direction)) return false;
	const FVector End = Origin + Direction * 100000.f;
	anatomia::Vec3 A{Origin.X, Origin.Y, Origin.Z}, B{End.X, End.Y, End.Z};
	FVector Normal;
	float Offset = 0.f;
	ClipPlane(Normal, Offset);
	if (ClipAxis != 0 && !anatomia::ClipSegment(A, B, {Normal.X, Normal.Y, Normal.Z}, Offset)) return false;

	FHitResult Hit;
	FCollisionQueryParams Params;
	Params.bTraceComplex = true;
	if (!GetWorld()->LineTraceSingleByChannel(Hit, FVector(A.x, A.y, A.z), FVector(B.x, B.y, B.z),
		ECC_Visibility, Params))
	{
		return false;
	}
	Index = Meshes.IndexOfByKey(Hit.GetComponent());
	Point = Hit.ImpactPoint;
	return Index != INDEX_NONE;
}

void AAnatomiaController::Pick(bool bAdd)
{
	int32 Index = INDEX_NONE;
	FVector Point;
	const bool bHit = TraceMesh(Index, Point);
	if (bQuizWaiting)
	{
		if (bHit) AnswerQuiz(Index);
		return;
	}
	if (!bHit)
	{
		// Pendant une visite, un clic dans le vide garde l'etape en surbrillance.
		if (ClickMode == EAnatomiaClick::Select && !bAdd && TourIndex == INDEX_NONE) Select({}, std::string(), FString());
		return;
	}
	if (ClickMode == EAnatomiaClick::Measure) { AddMeasurePoint(Point); return; }
	if (ClickMode == EAnatomiaClick::Marker) { AddMarker(Index, Point); return; }

	const std::string Id = Parts[Index].Id;
	if (bAdd)
	{
		// Ctrl + clic : ajoute ou retire de la selection.
		std::set<std::string> Next = Selection;
		if (!Next.erase(Id)) Next.insert(Id);
		Select(Next, std::string(TCHAR_TO_UTF8(TEXT("Sélection multiple"))), TEXT("-"));
		return;
	}
	for (const anatomia::Concept& C : Concepts)
	{
		if (C.elements.count(Id))
		{
			Select({Id}, C.name, Wide(C.id) + TEXT(" / ") + Wide(Id));
			return;
		}
	}
	Select({Id}, Id, Wide(Id));
}

// Choix dans la liste : revele les couches masquees et cadre la structure.
void AAnatomiaController::SelectConcept(int32 Index)
{
	if (bQuizWaiting) return;
	StopTour();
	const anatomia::Concept& C = Concepts[Index];
	std::set<std::string> StillHidden = Atlas.Hidden();
	for (const std::string& E : C.elements) StillHidden.erase(E);
	Atlas.SetHidden(StillHidden);
	bool bShownAlready = false;
	for (const std::string& E : C.elements)
	{
		if (MeshById.count(E) && IsShown(MeshById.at(E))) { bShownAlready = true; break; }
	}
	if (!bShownAlready)
	{
		for (const std::string& E : C.elements)
		{
			if (MeshById.count(E)) LayerState[static_cast<int32>(anatomia::LayerOf(Parts[MeshById.at(E)].Category))] = 0;
		}
	}
	Select(C.elements, C.name, Wide(C.id));
	Frame();
	if (Explode > 0.f) FrameVisible();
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
	SearchText = Query;
	const std::string Q = TCHAR_TO_UTF8(*Query);
	std::vector<std::pair<int, int32>> Ranked;
	for (int32 i = static_cast<int32>(Concepts.size()) - 1; i >= 0; --i)
	{
		bool bLoaded = false;
		for (const std::string& E : Concepts[i].elements) if (MeshById.count(E)) { bLoaded = true; break; }
		if (!bLoaded) continue;
		const int Score = anatomia::SearchScore(Concepts[i].name, Translations.Translate(Concepts[i].name), Q);
		if (Score > 0) Ranked.push_back({Score, i});
	}
	std::stable_sort(Ranked.begin(), Ranked.end(),
		[](const std::pair<int, int32>& X, const std::pair<int, int32>& Y) { return X.first > Y.first; });
	Results.Reset();
	for (size_t n = 0; n < Ranked.size() && n < 300; ++n) Results.Add(MakeShared<int32>(Ranked[n].second));
	if (List.IsValid()) List->RequestListRefresh();
}

std::set<std::string> AAnatomiaController::ElementsOf(const std::vector<std::string>& Wanted) const
{
	std::set<std::string> Out;
	for (const anatomia::Concept& C : Concepts)
	{
		if (std::find(Wanted.begin(), Wanted.end(), C.name) != Wanted.end()) Out.insert(C.elements.begin(), C.elements.end());
	}
	return Out;
}

// Visite guidee : le trajet entier est isole, l'etape courante est opaque, le reste translucide.
void AAnatomiaController::StartTour(int32 Index)
{
	if (NextFile < Pending.Num() || Index < 0 || Index >= static_cast<int32>(Tours.size())
		|| Tours[Index].steps.empty()) return;
	ResetAll();
	TourIndex = Index;
	StepIndex = 0;
	ShowTourStep();
}

void AAnatomiaController::ShowTourStep()
{
	if (TourIndex == INDEX_NONE) return;
	std::vector<std::string> Path;
	for (const anatomia::TourStep& Each : Tours[TourIndex].steps)
	{
		for (const std::string& E : ElementsOf(Each.names))
		{
			if (!MeshById.count(E)) continue;
			Path.push_back(E);
			LayerState[static_cast<int32>(anatomia::LayerOf(Parts[MeshById.at(E)].Category))] = 0;
		}
	}
	if (Path.empty()) { Announce(TEXT("Structures de la visite absentes des données.")); return; }
	Atlas.IsolateMany(Path);
	const anatomia::TourStep& Step = Tours[TourIndex].steps[StepIndex];
	bGhostOthers = true;
	Select(ElementsOf(Step.names), Step.names.front(), TEXT("visite"));
	Frame();
	// Recul pour garder le contexte autour de l'etape.
	ViewDistance *= 1.5f;
	TourClock = 0.f;
}

void AAnatomiaController::MoveTour(int32 Delta)
{
	if (TourIndex == INDEX_NONE) return;
	const int32 Last = static_cast<int32>(Tours[TourIndex].steps.size()) - 1;
	StepIndex = FMath::Clamp(StepIndex + Delta, 0, Last);
	if (StepIndex == Last) bTourPlay = false;
	ShowTourStep();
}

void AAnatomiaController::StopTour()
{
	if (TourIndex != INDEX_NONE) ResetAll();
}

// Acces rapide : reinitialise puis isole un ensemble de structures.
void AAnatomiaController::Explore(const std::vector<std::string>& Wanted, const FString& Label, const std::string& FactKey)
{
	if (NextFile < Pending.Num()) return;
	const std::set<std::string> Elements = ElementsOf(Wanted);
	bool bAny = false;
	for (const std::string& E : Elements) bAny |= MeshById.count(E) > 0;
	if (!bAny) { Announce(TEXT("Structure absente des données chargées.")); return; }
	ResetAll();
	Select(Elements, FactKey, TEXT("groupe"));
	TitleText = Label;
	SubtitleText.Reset();
	Isolate();
	Tab = 0;
}

void AAnatomiaController::ShowOnlyLayer(int32 Layer)
{
	if (NextFile < Pending.Num()) return;
	ResetAll();
	for (int32 i = 0; i < LayerCount; ++i) LayerState[i] = i == Layer ? 0 : 2;
	Apply();
	Frame();
}

FVector AAnatomiaController::PartOffset(int32 Index) const
{
	const bool bMoved = Explode > 0.f && Index < static_cast<int32>(LayoutOffsets.size());
	return bMoved ? LayoutOffsets[Index] * Explode : FVector::ZeroVector;
}

// Reperage des pieces animees : coeur, poumons, diaphragme.
void AAnatomiaController::PrepareAnimations()
{
	Animated.clear();
	auto AddGroup = [this](const std::set<std::string>& Elements, const std::set<std::string>& Atria, uint8 Kind, bool bFromTop)
	{
		FBox Box(ForceInit);
		for (const std::string& E : Elements)
		{
			if (!MeshById.count(E)) continue;
			const FAnatomyPart& P = Parts[MeshById.at(E)];
			Box += P.Center - P.Half;
			Box += P.Center + P.Half;
		}
		if (!Box.IsValid) return;
		FVector Pivot = Box.GetCenter();
		if (bFromTop) Pivot.Z = Box.Max.Z;
		for (const std::string& E : Elements)
		{
			if (!MeshById.count(E)) continue;
			FAnimatedPart A;
			A.Index = MeshById.at(E);
			A.Kind = Atria.count(E) ? 0 : Kind;
			A.Pivot = Pivot;
			Animated.push_back(A);
		}
	};
	AddGroup(ElementsOf({"heart"}), ElementsOf({"right atrium", "left atrium", "wall of right atrium", "wall of left atrium"}), 1, false);
	AddGroup(ElementsOf({"right lung"}), {}, 2, true);
	AddGroup(ElementsOf({"left lung"}), {}, 2, true);
	AddGroup(ElementsOf({"diaphragm"}), {}, 3, false);
}

void AAnatomiaController::Animate(float DeltaTime)
{
	if (!bBeat && !bBreathe) return;
	AnimTime += DeltaTime;
	for (const FAnimatedPart& A : Animated)
	{
		const bool bCardiac = A.Kind < 2;
		if (bCardiac ? !bBeat : !bBreathe) continue;
		FVector Move = PartOffset(A.Index);
		double Factor = 1.0;
		if (bCardiac) Factor = anatomia::HeartScale(AnimTime, A.Kind == 0);
		else if (A.Kind == 2) Factor = 1.0 + 0.06 * anatomia::Breath(AnimTime);
		else Move.Z -= 1.5 * anatomia::Breath(AnimTime);
		Meshes[A.Index]->SetRelativeLocation(Move + A.Pivot * (1.0 - Factor));
		Meshes[A.Index]->SetRelativeScale3D(FVector(Factor));
	}
}

void AAnatomiaController::RestPose()
{
	for (const FAnimatedPart& A : Animated)
	{
		Meshes[A.Index]->SetRelativeScale3D(FVector(1.0));
		Meshes[A.Index]->SetRelativeLocation(PartOffset(A.Index));
	}
}

void AAnatomiaController::ToggleBeat()
{
	bBeat = !bBeat;
	RestPose();
}

void AAnatomiaController::ToggleBreathing()
{
	bBreathe = !bBreathe;
	RestPose();
}

// Liste les structures contenues dans la selection.
void AAnatomiaController::ShowComponents()
{
	if (Selection.empty()) return;
	Results.Reset();
	for (int32 i = static_cast<int32>(Concepts.size()) - 1; i >= 0 && Results.Num() < 300; --i)
	{
		const std::set<std::string>& E = Concepts[i].elements;
		if (E.size() < Selection.size() && std::includes(Selection.begin(), Selection.end(), E.begin(), E.end()))
		{
			Results.Add(MakeShared<int32>(i));
		}
	}
	if (List.IsValid()) List->RequestListRefresh();
	Announce(FString::Printf(TEXT("%d structures contenues dans la sélection"), Results.Num()));
}

void AAnatomiaController::PlayerTick(float DeltaTime)
{
	Super::PlayerTick(DeltaTime);
	if (NextFile < Pending.Num()) LoadSome();
	Fps = FMath::Lerp(Fps, 1.f / FMath::Max(DeltaTime, 0.0001f), 0.05f);
	MessageTime = FMath::Max(0.f, MessageTime - DeltaTime);
	if (bTurntable && !bDragging) ViewYaw += 12.f * DeltaTime;

	Animate(DeltaTime);
	if (!RefineQueue.empty()) RefineSome();
	if (bTourPlay && TourIndex != INDEX_NONE)
	{
		TourClock += DeltaTime;
		if (TourClock > 6.f) MoveTour(1);
	}
	UpdateHover(DeltaTime);
	UpdateCamera(DeltaTime);
	if (bFocusView && ViewSurface.IsValid())
	{
		bFocusView = false;
		FSlateApplication::Get().SetKeyboardFocus(ViewSurface);
	}
}

void AAnatomiaController::Orbit(const FVector2D& Delta)
{
	ViewYaw += static_cast<float>(Delta.X) * 0.4f;
	ViewPitch = FMath::Clamp(ViewPitch - static_cast<float>(Delta.Y) * 0.4f, -89.f, 89.f);
}

void AAnatomiaController::Pan(const FVector2D& Delta)
{
	const FRotationMatrix Axes(FRotator(OrbitPitch, OrbitYaw, 0.f));
	const float Scale = OrbitDistance * 0.0008f;
	ViewTargetPoint += (-Axes.GetUnitAxis(EAxis::Y) * Delta.X + Axes.GetUnitAxis(EAxis::Z) * Delta.Y) * Scale;
}

void AAnatomiaController::Zoom(float Steps)
{
	ViewDistance = FMath::Clamp(ViewDistance * FMath::Pow(0.85f, Steps), 5.f, 6000.f);
}

void AAnatomiaController::HoverAt(const FVector2D& Pixel)
{
	MousePixel = Pixel;
	bMouseOnView = true;
}

void AAnatomiaController::HoverEnd()
{
	bMouseOnView = false;
}

void AAnatomiaController::ClickAt(const FVector2D& Pixel, bool bAdd, bool bDouble)
{
	MousePixel = Pixel;
	const bool bWasAnswering = bQuizWaiting;
	Pick(bAdd);
	// Double clic : isole la structure visee.
	if (bDouble && !bWasAnswering && ClickMode == EAnatomiaClick::Select) Isolate();
}

bool AAnatomiaController::Shortcut(const FKey& Key, bool bControl)
{
	if (bControl && Key == EKeys::Z) { Atlas.Undo(); Apply(); }
	else if (bControl && Key == EKeys::Y) { Atlas.Redo(); Apply(); }
	else if (Key == EKeys::F) Frame();
	else if (Key == EKeys::H) HideSelection();
	else if (Key == EKeys::I) Isolate();
	else if (Key == EKeys::P) bPanels = !bPanels;
	else if (Key == EKeys::M) SetClickMode(EAnatomiaClick::Measure);
	else if (Key == EKeys::B) ToggleBeat();
	else if (Key == EKeys::R) ToggleBreathing();
	else if (Key == EKeys::C) CaptureImage();
	else if (Key == EKeys::F1) bHelp = !bHelp;
	else if (Key == EKeys::F11) ToggleWindowMode();
	else if (Key == EKeys::Escape && bHelp) bHelp = false;
	else if (Key == EKeys::Escape && TourIndex != INDEX_NONE) StopTour();
	else if (Key == EKeys::SpaceBar && TourIndex != INDEX_NONE) MoveTour(1);
	else if (Key == EKeys::BackSpace && TourIndex != INDEX_NONE) MoveTour(-1);
	else if (Key == EKeys::Escape && ClickMode != EAnatomiaClick::Select) SetClickMode(ClickMode);
	else if (Key == EKeys::Escape && !Selection.empty() && !bQuizWaiting) Select({}, std::string(), FString());
	else if (Key == EKeys::T) bLabels = !bLabels;
	else if (Key == EKeys::Home) ResetAll();
	else if (Key == EKeys::One) SetView(-90.f, 0.f);
	else if (Key == EKeys::Two) SetView(90.f, 0.f);
	else if (Key == EKeys::Three) SetView(0.f, 0.f);
	else if (Key == EKeys::Four) SetView(-90.f, -89.f);
	else if (Key == EKeys::Left) ViewYaw -= 10.f;
	else if (Key == EKeys::Right) ViewYaw += 10.f;
	else if (Key == EKeys::Up) ViewPitch = FMath::Min(89.f, ViewPitch + 10.f);
	else if (Key == EKeys::Down) ViewPitch = FMath::Max(-89.f, ViewPitch - 10.f);
	else return false;
	return true;
}
