#pragma once
#include "CoreMinimal.h"
#include "GameFramework/PlayerController.h"
#include "Anatomy/Classify.h"
#include "Anatomy/Explode.h"
#include "Anatomy/French.h"
#include "Anatomy/Labels.h"
#include "Anatomy/Motion.h"
#include "Anatomy/Refine.h"
#include "Anatomy/Session.h"
#include "Anatomy/Tour.h"
#include <map>
#include "AnatomiaController.generated.h"

class ACameraActor;
class AHUD;
class UDirectionalLightComponent;
class UMaterialInterface;
class UMaterialInstanceDynamic;
class UProceduralMeshComponent;
class UStaticMesh;
class SWidget;
template <typename T> class SListView;

struct FAnatomyPart
{
	std::string Id;
	anatomia::Category Category = anatomia::Category::Other;
	FVector Center = FVector::ZeroVector;
	FVector Half = FVector::ZeroVector;
	bool bGhost = false;
	// Fichier source, relu pour creer la version lissee a la demande.
	FString Path;
	bool bRefined = false;
};

// Piece animee : 0 oreillette, 1 ventricule et reste du coeur, 2 poumon, 3 diaphragme.
struct FAnimatedPart
{
	int32 Index = 0;
	uint8 Kind = 0;
	FVector Pivot = FVector::ZeroVector;
};

enum class EAnatomiaClick : uint8 { Select, Measure, Marker };

// Visualiseur : scene (Controller.cpp), outils (Tools.cpp), interface (Interface.cpp).
UCLASS()
class AAnatomiaController : public APlayerController
{
	GENERATED_BODY()
public:
	AAnatomiaController();
	virtual void BeginPlay() override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;
	virtual void PlayerTick(float DeltaTime) override;
	void DrawOverlay(AHUD& Hud);

	// Entrees, appelees par SAnatomiaCanvas.
	void Orbit(const FVector2D& Delta);
	void Pan(const FVector2D& Delta);
	void Zoom(float Steps);
	void HoverAt(const FVector2D& Pixel);
	void HoverEnd();
	void ClickAt(const FVector2D& Pixel, bool bAdd, bool bDouble);
	bool Shortcut(const FKey& Key, bool bControl);
	void SetDragging(bool bValue) { bDragging = bValue; }

private:
	static constexpr int32 LayerCount = static_cast<int32>(anatomia::Layer::Count);

	// Scene
	void StartLoading();
	void LoadSome();
	void FinishLoading();
	void SpawnCamera();
	void SpawnBackdrop();
	void UpdateCamera(float DeltaTime);
	void Frame();
	void FrameVisible();
	void UpdateLayout();
	void SetExplode(float Value);
	void SetView(float Yaw, float Pitch);
	void Apply();
	void ApplyMaterial(int32 Index);
	bool IsShown(int32 Index) const;
	void ClipPlane(FVector& Normal, float& Offset) const;
	bool TraceMesh(int32& Index, FVector& Point) const;

	// Selection
	void Pick(bool bAdd);
	void Select(const std::set<std::string>& Elements, const std::string& Name, const FString& ConceptId);
	void SelectConcept(int32 Index);
	void SelectBroader();
	void Isolate();
	void HideSelection();
	void ResetAll();
	void CycleLayer(int32 Layer);
	void Filter(const FString& Query);
	void ShowComponents();
	std::vector<std::string> SelectedLoaded() const;
	FString Display(const std::string& English) const;
	void Explore(const std::vector<std::string>& Wanted, const FString& Label, const std::string& FactKey);
	void ShowOnlyLayer(int32 Layer);
	std::set<std::string> ElementsOf(const std::vector<std::string>& Wanted) const;

	// Visites guidees
	void StartTour(int32 Index);
	void ShowTourStep();
	void MoveTour(int32 Delta);
	void StopTour();

	// Lissage d'affichage et etiquettes
	void UpdateDetail();
	void ShowSection(int32 Index);
	void RefineSome();
	void DrawLabels(AHUD& Hud);

	// Animations illustratives
	void PrepareAnimations();
	void Animate(float DeltaTime);
	void RestPose();
	void ToggleBeat();
	void ToggleBreathing();
	FVector PartOffset(int32 Index) const;

	// Application
	void LoadTexts();
	void CaptureImage();
	void OpenCaptureFolder();
	void ToggleWindowMode();
	void QuitApplication();
	void FocusViewSoon() { bFocusView = true; }

	// Outils
	void UpdateHover(float DeltaTime);
	void SetHovered(int32 Index);
	void SetClickMode(EAnatomiaClick Mode);
	void AddMeasurePoint(const FVector& Point);
	void AddMarker(int32 Index, const FVector& Point);
	void ClearMarkers();
	void SaveView(int32 Slot);
	void LoadView(int32 Slot);
	void StartQuiz();
	void AnswerQuiz(int32 Index);
	void StopQuiz();
	void CycleQuality();
	void CycleLighting();
	void ApplyLighting();
	void Announce(const FString& Message);

	void BuildInterface();

	UPROPERTY() TObjectPtr<UMaterialInterface> BaseMaterial;
	UPROPERTY() TObjectPtr<UMaterialInterface> OpaqueMaterial;
	UPROPERTY() TObjectPtr<UMaterialInterface> GlassMaterial;
	UPROPERTY() TObjectPtr<UStaticMesh> SphereMesh;
	UPROPERTY() TObjectPtr<ACameraActor> AtlasCamera;
	UPROPERTY() TObjectPtr<AActor> Body;
	UPROPERTY() TArray<TObjectPtr<UDirectionalLightComponent>> Lights;
	UPROPERTY() TArray<TObjectPtr<UProceduralMeshComponent>> Meshes;
	UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> Solid;
	UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> Glass;

	anatomia::Atlas Atlas;
	std::vector<anatomia::Concept> Concepts;
	std::map<std::string, std::vector<std::string>> PartNames;
	std::map<std::string, std::vector<std::string>> ClassNames;
	std::vector<FAnatomyPart> Parts;
	std::map<std::string, int32> MeshById;
	std::set<std::string> Selection;

	TArray<FString> Pending;
	int32 NextFile = 0;
	int32 Failed = 0;

	// 0 visible, 1 translucide, 2 masque.
	int32 LayerState[LayerCount] = {};
	int32 LayerSize[LayerCount] = {};
	bool bGhostOthers = false;
	bool bHighlight = true;
	bool bNaturalColors = true;

	int32 ClipAxis = 0;
	float ClipPosition = 0.5f;
	float ClipTilt = 0.5f;
	bool bClipFlip = false;
	bool bSectionFill = true;
	float Explode = 0.f;
	FBox VisibleBox = FBox(ForceInit);
	FVector BodyCenter = FVector::ZeroVector;

	EAnatomiaClick ClickMode = EAnatomiaClick::Select;
	int32 Hovered = INDEX_NONE;
	float HoverDelay = 0.f;
	TArray<FVector> MeasurePoints;
	std::vector<anatomia::Marker> Markers;
	FString NoteText;
	bool bQuizWaiting = false;
	int32 QuizTarget = INDEX_NONE;
	int32 QuizScore = 0;
	int32 QuizTotal = 0;
	FString QuizMessage;
	int32 Quality = -1;
	int32 Lighting = 1;
	bool bPanels = true;
	bool bTurntable = false;
	float Fps = 0.f;
	FString Message;
	float MessageTime = 0.f;

	TSharedPtr<SWidget> Interface;
	// Surface 3D : recoit le clavier apres un choix dans la liste ou la recherche.
	TSharedPtr<SWidget> ViewSurface;
	bool bFocusView = false;
	TSharedPtr<SListView<TSharedPtr<int32>>> List;
	TArray<TSharedPtr<int32>> Results;
	FString SearchText;
	FString Status;
	FString Orientation;
	FString TitleText;
	FString SubtitleText;
	FString FactText;
	FString DetailText;
	anatomia::Lexicon Translations;
	std::map<std::string, std::string> Facts;
	std::vector<FAnimatedPart> Animated;
	float AnimTime = 0.f;
	bool bBeat = false;
	bool bBreathe = false;
	bool bHelp = false;
	int32 Tab = 0;
	std::vector<anatomia::Tour> Tours;
	int32 TourIndex = INDEX_NONE;
	int32 StepIndex = 0;
	float TourClock = 0.f;
	bool bTourPlay = false;
	std::vector<int32> RefineQueue;
	bool bSmooth = true;
	bool bDetail = false;
	bool bLabels = false;

	FVector OrbitTarget = FVector(0, 0, 90);
	float OrbitYaw = -90.f;
	float OrbitPitch = 0.f;
	float OrbitDistance = 350.f;
	FVector ViewTargetPoint = FVector(0, 0, 90);
	float ViewYaw = -90.f;
	float ViewPitch = 0.f;
	float ViewDistance = 350.f;
	FVector2D MousePixel = FVector2D::ZeroVector;
	bool bMouseOnView = false;
	std::vector<int32> LayoutParts;
	std::vector<FVector> LayoutOffsets;
	bool bColumns = false;
	bool bDragging = false;
};
