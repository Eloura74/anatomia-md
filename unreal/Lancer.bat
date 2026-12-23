@echo off
set "UE=%USERPROFILE%\Epic Games\UE_5.9\Engine\Binaries\Win64\UnrealEditor.exe"
if not exist "%UE%" (echo Unreal introuvable : %UE% & pause & exit /b 1)
start "" "%UE%" "%~dp0AnatomiaMD.uproject" -game -windowed -ResX=1600 -ResY=900
