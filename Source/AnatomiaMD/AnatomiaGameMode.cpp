#include "AnatomiaGameMode.h"
#include "AnatomiaController.h"

AAnatomiaGameMode::AAnatomiaGameMode()
{
	DefaultPawnClass = nullptr;
	PlayerControllerClass = AAnatomiaController::StaticClass();
}
