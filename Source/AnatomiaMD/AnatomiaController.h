#pragma once
#include "CoreMinimal.h"
#include "GameFramework/PlayerController.h"
#include "Anatomy/BodyParts.h"
#include <map>
#include "AnatomiaController.generated.h"

class ACameraActor;
class UMaterialInterface;
class UMaterialInstanceDynamic;
class UProceduralMeshComponent;
class SWidget;
template <typename T> class SListView;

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
	void StartLoading();
	void LoadSome();
	void FinishLoading();
	void BuildInterface();
	void SpawnCamera();
	void UpdateCamera();
	void Frame();
	void Pick();
	void Select(const std::set<std::string>& Elements, const FString& Title, const FString& ConceptId);
	void SelectBroader();
	void Refresh();
	void Filter(const FString& Query);
	std::vector<std::string> SelectedLoaded() const;

	UPROPERTY() TObjectPtr<UMaterialInterface> BaseMaterial;
	UPROPERTY() TObjectPtr<ACameraActor> AtlasCamera;
	UPROPERTY() TObjectPtr<AActor> Body;
	UPROPERTY() TArray<TObjectPtr<UProceduralMeshComponent>> Meshes;
	UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> Materials;

	anatomia::Atlas Atlas;
	std::vector<anatomia::Concept> Concepts;
	std::vector<std::string> MeshIds;
	std::vector<FLinearColor> BaseColors;
	std::map<std::string, int32> MeshById;
	std::set<std::string> Selection;

	TArray<FString> Pending;
	int32 NextFile = 0;
	int32 Failed = 0;

	TSharedPtr<SWidget> Interface;
	TSharedPtr<SListView<TSharedPtr<int32>>> List;
	TArray<TSharedPtr<int32>> Results;
	FString Status;
	FString Card;

	FVector OrbitTarget = FVector(0, 0, 90);
	float OrbitYaw = -90.f;
	float OrbitPitch = 0.f;
	float OrbitDistance = 350.f;
	FVector2D LastMouse = FVector2D::ZeroVector;
	float DragLength = 0.f;
	bool bDragging = false;
};
