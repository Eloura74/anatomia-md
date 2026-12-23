@echo off
rem Telecharge le jeu officiel BodyParts3D 4.0 (PART-OF), environ 63 Mo. CC BY 4.0.
setlocal
set "BASE=https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST"
set "DEST=%~dp0..\Data\BodyParts3D"
if not exist "%DEST%" mkdir "%DEST%"
cd /d "%DEST%" || goto :err
for %%F in (partof_element_parts.txt isa_element_parts.txt partof_BP3D_4.0_obj_99.zip) do (
  if not exist "%%F" (
    curl -L --fail -o "%%F.part" "%BASE%/%%F" || goto :err
    ren "%%F.part" "%%F" || goto :err
  )
)
tar -xf partof_BP3D_4.0_obj_99.zip || goto :err
echo Source: %BASE% > provenance.txt
echo Date: %DATE% >> provenance.txt
echo Licence: CC BY 4.0 >> provenance.txt
certutil -hashfile partof_element_parts.txt SHA256 >> provenance.txt
certutil -hashfile isa_element_parts.txt SHA256 >> provenance.txt
certutil -hashfile partof_BP3D_4.0_obj_99.zip SHA256 >> provenance.txt
echo.
echo Termine.
pause
exit /b 0
:err
echo.
echo ECHEC du telechargement ou de la decompression.
pause
exit /b 1
