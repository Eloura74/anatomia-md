#pragma once
#include "CoreMinimal.h"
#include "GameFramework/HUD.h"
#include "AnatomiaHUD.generated.h"

UCLASS()
class AAnatomiaHUD : public AHUD
{
	GENERATED_BODY()
public:
	virtual void DrawHUD() override;
};
