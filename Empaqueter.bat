@echo off
setlocal
title ANATOMIA MD - creation de l'application Windows
set "UE=%USERPROFILE%\Epic Games\UE_5.9\Engine"
set "ICI=%~dp0"
if not exist "%UE%\Build\BatchFiles\RunUAT.bat" (
  echo Unreal introuvable : %UE%
  goto echec
)
if not exist "%ICI%Content\Anatomy\M_AnatomieOpaque_v3.uasset" (
  echo Materiaux absents : ouvrez d'abord le projet une fois dans l'editeur.
  goto echec
)
if not exist "%ICI%Data\BodyParts3D\partof_element_parts.txt" (
  echo Donnees absentes : lancez Tools\telecharger_donnees.bat
  goto echec
)
echo Fermez l'editeur Unreal avant de continuer.
pause
call "%UE%\Build\BatchFiles\RunUAT.bat" BuildCookRun -project="%ICI%AnatomiaMD.uproject" -noP4 -platform=Win64 -clientconfig=Shipping -build -cook -stage -pak -prereqs -archive -archivedirectory="%ICI%Distribution"
if errorlevel 1 (
  echo L'empaquetage a echoue. Envoyez les lignes contenant "Error" affichees ci-dessus.
  goto echec
)
set "APP=%ICI%Distribution\Windows"
robocopy "%ICI%Data\BodyParts3D" "%APP%\AnatomiaMD\Data\BodyParts3D" /E /NFL /NDL /NJH /NJS >nul
if errorlevel 8 (
  echo La copie des donnees anatomiques a echoue.
  goto echec
)
copy /y "%ICI%ASSET_LICENSES.md" "%APP%\LICENCES.md" >nul
echo.
echo Application prete : %APP%\AnatomiaMD.exe
explorer "%APP%"
pause
exit /b 0

:echec
pause
exit /b 1
