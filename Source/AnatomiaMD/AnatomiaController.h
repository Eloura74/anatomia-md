#pragma once
#include "CoreMinimal.h"
#include "GameFramework/PlayerController.h"
#include "Anatomy/Classify.h"
#include <map>
#include "AnatomiaController.generated.h"

class ACameraActor;
class UMaterialInterface;
class UMaterialInstanceDynamic;
class UProceduralMeshComponent;
class SWidget;
template <typename T> class SListView;

struct FAnatomyPart
{
	std::string Id;
	anatomia::Category Category = anatomia::Category::Other;
	FVector Center = FVector::ZeroVector;
	bool bGhost = false;
};

// Scene, camera, selection et interface du visualiseur.
UCLASS()
class AAnatomiaController : public APlayerController
{
	GENERATED_BODY()
public:
	AAnatomiaController();
	virtual void BeginPlay() override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;
	virtual void PlayerTick(float DeltaTime) override;

private:
	static constexpr int32 LayerCount = static_cast<int32>(anatomia::Layer::Count);

	void StartLoading();
	void LoadSome();
	void FinishLoading();
	void BuildInterface();
	void SpawnCamera();
	void UpdateCamera(float DeltaTime);
	void Frame();
	void SetView(float Yaw, float Pitch);
	void Pick();
	void Select(const std::set<std::string>& Elements, const FString& Title, const FString& ConceptId);
	void SelectBroader();
	void Isolate();
	void HideSelection();
	void ResetAll();
	void CycleLayer(int32 Layer);
	void Apply();
	void ApplyMaterial(int32 Index);
	void Filter(const FString& Query);
	bool IsShown(int32 Index) const;
	void ClipPlane(FVector& Normal, float& Offset) const;
	std::vector<std::string> SelectedLoaded() const;

	UPROPERTY() TObjectPtr<UMaterialInterface> BaseMaterial;
	UPROPERTY() TObjectPtr<UMaterialInterface> OpaqueMaterial;
	UPROPERTY() TObjectPtr<UMaterialInterface> GlassMaterial;
	UPROPERTY() TObjectPtr<ACameraActor> AtlasCamera;
	UPROPERTY() TObjectPtr<AActor> Body;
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
	float Explode = 0.f;
	FBox VisibleBox = FBox(ForceInit);
	FVector BodyCenter = FVector::ZeroVector;

	TSharedPtr<SWidget> Interface;
	TSharedPtr<SListView<TSharedPtr<int32>>> List;
	TArray<TSharedPtr<int32>> Results;
	FString Status;
	FString Orientation;
	FString Card;

	FVector OrbitTarget = FVector(0, 0, 90);
	float OrbitYaw = -90.f;
	float OrbitPitch = 0.f;
	float OrbitDistance = 350.f;
	FVector ViewTargetPoint = FVector(0, 0, 90);
	float ViewYaw = -90.f;
	float ViewPitch = 0.f;
	float ViewDistance = 350.f;
	FVector2D LastMouse = FVector2D::ZeroVector;
	float DragLength = 0.f;
	bool bDragging = false;
};
