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

	FLinearColor TissueColor(anatomia::Tissue T)
	{
		switch (T)
		{
		case anatomia::Tissue::Artery: return FLinearColor(0.45f, 0.02f, 0.02f);
		case anatomia::Tissue::Vein:   return FLinearColor(0.03f, 0.08f, 0.40f);
		case anatomia::Tissue::Nerve:  return FLinearColor(0.75f, 0.55f, 0.08f);
		case anatomia::Tissue::Muscle: return FLinearColor(0.30f, 0.05f, 0.04f);
		case anatomia::Tissue::Bone:   return FLinearColor(0.68f, 0.60f, 0.45f);
		case anatomia::Tissue::Skin:   return FLinearColor(0.55f, 0.32f, 0.22f);
		default:                       return FLinearColor(0.38f, 0.20f, 0.18f);
		}
	}
	const FLinearColor Highlight(0.02f, 0.60f, 0.75f);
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
	UpdateCamera();
}

void AAnatomiaController::UpdateCamera()
{
	const FRotator Rotation(OrbitPitch, OrbitYaw, 0.f);
	AtlasCamera->SetActorLocationAndRotation(OrbitTarget - Rotation.Vector() * OrbitDistance, Rotation);
}

void AAnatomiaController::StartLoading()
{
	Concepts = anatomia::ParseElementParts(ReadText(DataDir() / TEXT("partof_element_parts.txt")));
	IFileManager::Get().FindFilesRecursive(Pending, *DataDir(), TEXT("*.obj"), true, false);
	Pending.Sort();
	if (Pending.Num() == 0)
	{
		Status = FString::Printf(TEXT("Donnees absentes. Lancez Tools\\telecharger_donnees.bat, puis relancez.\n%s"), *DataDir());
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

		// Concepts tries du plus precis au plus large.
		std::string Name = Id;
		anatomia::Tissue Tissue = anatomia::Tissue::Other;
		bool bNamed = false;
		for (const anatomia::Concept& C : Concepts)
		{
			if (!C.elements.count(Id)) continue;
			if (!bNamed) { Name = C.name; bNamed = true; }
			Tissue = anatomia::GuessTissue(C.name);
			if (Tissue != anatomia::Tissue::Other) break;
		}
		if (!Atlas.Add({Id, "", Name, Name, "BodyParts3D"})) { ++Failed; continue; }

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

		UMaterialInstanceDynamic* Material = UMaterialInstanceDynamic::Create(BaseMaterial, this);
		const FLinearColor Color = TissueColor(Tissue);
		Material->SetVectorParameterValue(TEXT("Color"), Color);
		Mesh->SetMaterial(0, Material);

		MeshById[Id] = Meshes.Num();
		MeshIds.push_back(Id);
		BaseColors.push_back(Color);
		Meshes.Add(Mesh);
		Materials.Add(Material);
	}
	Status = FString::Printf(TEXT("Chargement %d / %d"), NextFile, Pending.Num());
	if (NextFile >= Pending.Num()) FinishLoading();
}

void AAnatomiaController::FinishLoading()
{
	std::vector<std::string> Skin;
	for (const anatomia::Concept& C : Concepts)
	{
		if (anatomia::Fold(C.name) == "skin")
		{
			for (const std::string& E : C.elements) if (MeshById.count(E)) Skin.push_back(E);
		}
	}
	if (!Skin.empty()) Atlas.HideMany(Skin);
	Status = FString::Printf(TEXT("%d maillages charges, %d en echec. Atlas partiel, non valide medicalement."),
		Meshes.Num(), Failed);
	Filter(TEXT(""));
	Refresh();
	Frame();
}

void AAnatomiaController::Refresh()
{
	for (int32 i = 0; i < Meshes.Num(); ++i)
	{
		const bool bVisible = Atlas.IsVisible(MeshIds[i]);
		Meshes[i]->SetVisibility(bVisible);
		Meshes[i]->SetCollisionEnabled(bVisible ? ECollisionEnabled::QueryOnly : ECollisionEnabled::NoCollision);
		Materials[i]->SetVectorParameterValue(TEXT("Color"), Selection.count(MeshIds[i]) ? Highlight : BaseColors[i]);
	}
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
	Card = Elements.empty() ? FString() : FString::Printf(TEXT(
		"%s\n\nNom francais : non disponible\nIdentifiant : %s\nMaillages : %d\n\n")
		TEXT("Source : BodyParts3D 4.0 (PART-OF)\nLicence : CC BY 4.0\nRelecture anatomique : aucune"),
		*Title, *ConceptId, static_cast<int32>(Elements.size()));
	Refresh();
}

void AAnatomiaController::SelectBroader()
{
	const int32 i = anatomia::Broader(Concepts, Selection);
	if (i >= 0) Select(Concepts[i].elements, Wide(Concepts[i].name), Wide(Concepts[i].id));
}

void AAnatomiaController::Pick()
{
	FVector Origin, Direction;
	if (!DeprojectMousePositionToWorld(Origin, Direction)) return;
	FHitResult Hit;
	FCollisionQueryParams Params;
	Params.bTraceComplex = true;
	if (!GetWorld()->LineTraceSingleByChannel(Hit, Origin, Origin + Direction * 100000.f, ECC_Visibility, Params))
	{
		Select({}, FString(), FString());
		return;
	}
	const int32 Index = Meshes.IndexOfByKey(Hit.GetComponent());
	if (Index == INDEX_NONE) return;
	const std::string& Id = MeshIds[Index];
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
		const bool bWanted = Selection.empty() || Selection.count(MeshIds[i]);
		if (bWanted && Atlas.IsVisible(MeshIds[i])) Box += Meshes[i]->Bounds.GetBox();
	}
	if (!Box.IsValid) return;
	OrbitTarget = Box.GetCenter();
	OrbitDistance = FMath::Max(10.f, static_cast<float>(Box.GetExtent().Size()) * 3.2f);
	UpdateCamera();
}

void AAnatomiaController::Filter(const FString& Query)
{
	const std::string Q = anatomia::Fold(TCHAR_TO_UTF8(*Query));
	Results.Reset();
	for (int32 i = static_cast<int32>(Concepts.size()) - 1; i >= 0 && Results.Num() < 300; --i)
	{
		bool bLoaded = false;
		for (const std::string& E : Concepts[i].elements) if (MeshById.count(E)) { bLoaded = true; break; }
		if (bLoaded && (Q.empty() || anatomia::Fold(Concepts[i].name).find(Q) != std::string::npos))
		{
			Results.Add(MakeShared<int32>(i));
		}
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
			OrbitYaw += static_cast<float>(Delta.X) * 0.35f;
			OrbitPitch = FMath::Clamp(OrbitPitch - static_cast<float>(Delta.Y) * 0.35f, -85.f, 85.f);
		}
		else if (bRight)
		{
			const FRotationMatrix Axes(FRotator(OrbitPitch, OrbitYaw, 0.f));
			const float Scale = OrbitDistance * 0.0008f;
			OrbitTarget += (-Axes.GetUnitAxis(EAxis::Y) * Delta.X + Axes.GetUnitAxis(EAxis::Z) * Delta.Y) * Scale;
		}
		LastMouse = Mouse;
	}
	if (WasInputKeyJustReleased(EKeys::LeftMouseButton) && bDragging && DragLength < 5.f) Pick();
	if (!bLeft && !bRight) bDragging = false;

	if (WasInputKeyJustPressed(EKeys::MouseScrollUp)) OrbitDistance = FMath::Max(5.f, OrbitDistance * 0.88f);
	if (WasInputKeyJustPressed(EKeys::MouseScrollDown)) OrbitDistance = FMath::Min(2000.f, OrbitDistance * 1.14f);
	if (WasInputKeyJustPressed(EKeys::F)) Frame();
	if (WasInputKeyJustPressed(EKeys::H)) { Atlas.HideMany(SelectedLoaded()); Refresh(); }
	if (WasInputKeyJustPressed(EKeys::I)) { Atlas.IsolateMany(SelectedLoaded()); Refresh(); Frame(); }
	UpdateCamera();
}

void AAnatomiaController::BuildInterface()
{
	UGameViewportClient* Viewport = GetWorld()->GetGameViewport();
	if (!Viewport) return;

	const FSlateBrush* White = FCoreStyle::Get().GetBrush("WhiteBrush");
	const FLinearColor Panel(0.012f, 0.014f, 0.017f, 0.96f);
	const FSlateFontInfo Small = FCoreStyle::GetDefaultFontStyle("Regular", 10);
	const FSlateFontInfo Title = FCoreStyle::GetDefaultFontStyle("Bold", 14);

	auto Button = [Small](const FString& Label, TFunction<void()> Action)
	{
		return SNew(SButton)
			.IsFocusable(false)
			.OnClicked_Lambda([Action]() { Action(); return FReply::Handled(); })
			[ SNew(STextBlock).Font(Small).Text(FText::FromString(Label)) ];
	};

	TSharedRef<SWidget> Left = SNew(SBorder).BorderImage(White).BorderBackgroundColor(Panel).Padding(10)
	[
		SNew(SVerticalBox)
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 8)
		[ SNew(STextBlock).Font(Title).Text(FText::FromString(TEXT("ANATOMIA MD"))) ]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 8)
		[
			SNew(SEditableTextBox)
			.HintText(FText::FromString(TEXT("Rechercher (nom anglais) : heart, liver...")))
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

	TSharedRef<SWidget> Right = SNew(SBorder).BorderImage(White).BorderBackgroundColor(Panel).Padding(10)
	[
		SNew(SVerticalBox)
		+ SVerticalBox::Slot().FillHeight(1.f)
		[
			SNew(STextBlock).Font(Small).AutoWrapText(true)
			.Text_Lambda([this]() { return FText::FromString(Card.IsEmpty() ? FString(TEXT("Cliquez sur une structure.")) : Card); })
		]
		+ SVerticalBox::Slot().AutoHeight()
		[ Button(TEXT("Niveau superieur"), [this]() { SelectBroader(); }) ]
		+ SVerticalBox::Slot().AutoHeight()
		[ Button(TEXT("Isoler (I)"), [this]() { Atlas.IsolateMany(SelectedLoaded()); Refresh(); Frame(); }) ]
		+ SVerticalBox::Slot().AutoHeight()
		[ Button(TEXT("Masquer (H)"), [this]() { Atlas.HideMany(SelectedLoaded()); Refresh(); }) ]
		+ SVerticalBox::Slot().AutoHeight()
		[ Button(TEXT("Tout afficher"), [this]() { Atlas.ShowAll(); Refresh(); }) ]
		+ SVerticalBox::Slot().AutoHeight()
		[ Button(TEXT("Annuler"), [this]() { Atlas.Undo(); Refresh(); }) ]
		+ SVerticalBox::Slot().AutoHeight()
		[ Button(TEXT("Retablir"), [this]() { Atlas.Redo(); Refresh(); }) ]
		+ SVerticalBox::Slot().AutoHeight()
		[ Button(TEXT("Recadrer (F)"), [this]() { Frame(); }) ]
		+ SVerticalBox::Slot().AutoHeight().Padding(0, 10, 0, 0)
		[
			SNew(STextBlock).Font(Small).AutoWrapText(true)
			.Text(FText::FromString(TEXT("BodyParts3D, (c) The Database Center for Life Science licensed under CC Attribution 4.0 International. Couleurs indicatives.")))
		]
	];

	Interface = SNew(SOverlay)
		+ SOverlay::Slot().HAlign(HAlign_Left)[ SNew(SBox).WidthOverride(320.f)[ Left ] ]
		+ SOverlay::Slot().HAlign(HAlign_Right)[ SNew(SBox).WidthOverride(280.f)[ Right ] ]
		+ SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Bottom).Padding(0, 0, 0, 12)
		[
			SNew(STextBlock).Font(Small).Text_Lambda([this]() { return FText::FromString(Status); })
		];
	Viewport->AddViewportWidgetContent(Interface.ToSharedRef(), 10);
}
