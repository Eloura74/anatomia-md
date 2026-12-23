#include "AnatomiaHUD.h"
#include "AnatomiaController.h"

void AAnatomiaHUD::DrawHUD()
{
	Super::DrawHUD();
	if (AAnatomiaController* Viewer = Cast<AAnatomiaController>(GetOwningPlayerController()))
	{
		Viewer->DrawOverlay(*this);
	}
}
