#pragma once
// Petits utilitaires communs aux fichiers du module.
#include "CoreMinimal.h"
#include "HAL/FileManager.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include <string>

namespace AnatomiaUtil
{
	inline FString DataDir() { return FPaths::ConvertRelativePathToFull(FPaths::ProjectDir() / TEXT("Data/BodyParts3D")); }
	inline FString SaveDir() { return FPaths::ConvertRelativePathToFull(FPaths::ProjectSavedDir() / TEXT("Anatomia")); }
	inline FString Wide(const std::string& S) { return FString(UTF8_TO_TCHAR(S.c_str())); }

	inline std::string ReadText(const FString& Path)
	{
		TArray<uint8> Bytes;
		if (!IFileManager::Get().FileExists(*Path) || !FFileHelper::LoadFileToArray(Bytes, *Path) || Bytes.Num() == 0)
		{
			return std::string();
		}
		return std::string(reinterpret_cast<const char*>(Bytes.GetData()), Bytes.Num());
	}

	inline bool WriteText(const FString& Path, const std::string& Data)
	{
		IFileManager::Get().MakeDirectory(*FPaths::GetPath(Path), true);
		return FFileHelper::SaveStringToFile(Wide(Data), *Path, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
	}

	inline const TCHAR* LayerName(int32 Layer)
	{
		static const TCHAR* Names[] = { TEXT("Peau"), TEXT("Muscles"), TEXT("Os, cartilages, ligaments"),
			TEXT("Artères"), TEXT("Veines"), TEXT("Nerfs et encéphale"), TEXT("Organes"), TEXT("Non classé") };
		return Names[Layer];
	}
}
