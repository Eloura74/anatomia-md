#include "AnatomiaGameMode.h"
#include "AnatomiaController.h"
#include "AnatomiaHUD.h"

AAnatomiaGameMode::AAnatomiaGameMode()
{
	DefaultPawnClass = nullptr;
	PlayerControllerClass = AAnatomiaController::StaticClass();
	HUDClass = AAnatomiaHUD::StaticClass();
}
