; Installateur Windows de la version hors ligne d'ANATOMIA MD.
; makensis -DSOURCE=<dist/offline> -DOUT=<fichier.exe> -DVERSION=<x.y> AnatomiaMD.nsi
; Installation par utilisateur, sans droits administrateur. L'application est la page autonome
; AnatomiaMD.html, ouverte dans une fenetre Microsoft Edge sans barre d'adresse.
Unicode true
!include "MUI2.nsh"
!include "FileFunc.nsh"

!define APP "ANATOMIA MD"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\AnatomiaMDWeb"

Name "${APP}"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\AnatomiaMD"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "${APP} ${VERSION} - atlas anatomique pedagogique"

VIProductVersion "${VERSION}.0.0"
VIAddVersionKey /LANG=1036 "ProductName" "${APP}"
VIAddVersionKey /LANG=1036 "FileDescription" "Installateur ${APP}"
VIAddVersionKey /LANG=1036 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=1036 "LegalCopyright" "Modeles : BodyParts3D, (C) DBCLS, CC BY-SA 2.1 JP"

!define MUI_ICON "anatomia.ico"
!define MUI_UNICON "anatomia.ico"
!define MUI_WELCOMEPAGE_TEXT "ANATOMIA MD est un atlas anatomique 3D qui fonctionne sans connexion Internet.$\r$\n$\r$\nOutil pédagogique, non validé médicalement : aucun usage diagnostique.$\r$\n$\r$\nAucun droit administrateur n'est nécessaire."
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Lancer ANATOMIA MD"
!define MUI_FINISHPAGE_RUN_FUNCTION Lancer
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "French"

Var Edge
Var Cible
Var Arguments

; Edge est present sur Windows 10 et 11 ; a defaut, la page s'ouvre avec le navigateur par defaut.
Function TrouverEdge
  ReadRegStr $Edge HKLM "Software\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe" ""
  ${If} $Edge == ""
    ReadRegStr $Edge HKCU "Software\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe" ""
  ${EndIf}
  ${If} $Edge == ""
    StrCpy $Edge "$PROGRAMFILES32\Microsoft\Edge\Application\msedge.exe"
  ${EndIf}
  ${If} ${FileExists} "$Edge"
    StrCpy $Cible "$Edge"
    StrCpy $Arguments '--app="file:///$INSTDIR\AnatomiaMD.html"'
  ${Else}
    StrCpy $Cible "$INSTDIR\AnatomiaMD.html"
    StrCpy $Arguments ""
  ${EndIf}
FunctionEnd

Function Lancer
  ExecShell "open" "$SMPROGRAMS\${APP}.lnk"
FunctionEnd

Section "Application"
  SetOutPath "$INSTDIR"
  File "${SOURCE}\AnatomiaMD.html"
  File "${SOURCE}\LICENCES.txt"
  File "anatomia.ico"
  WriteUninstaller "$INSTDIR\Desinstaller.exe"
  Call TrouverEdge
  CreateShortcut "$SMPROGRAMS\${APP}.lnk" "$Cible" "$Arguments" "$INSTDIR\anatomia.ico" 0
  CreateShortcut "$DESKTOP\${APP}.lnk" "$Cible" "$Arguments" "$INSTDIR\anatomia.ico" 0
  WriteRegStr HKCU "${KEY}" "DisplayName" "${APP}"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\anatomia.ico"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Desinstaller.exe"'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${KEY}" "EstimatedSize" "$0"
SectionEnd

; Seuls les fichiers poses par l'installateur sont supprimes, jamais un dossier entier.
Section "Uninstall"
  Delete "$DESKTOP\${APP}.lnk"
  Delete "$SMPROGRAMS\${APP}.lnk"
  Delete "$INSTDIR\AnatomiaMD.html"
  Delete "$INSTDIR\LICENCES.txt"
  Delete "$INSTDIR\anatomia.ico"
  Delete "$INSTDIR\Desinstaller.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${KEY}"
SectionEnd
