@echo off
rem Telecharge le jeu officiel BodyParts3D 4.0 (PART-OF), environ 63 Mo. CC BY 4.0.
setlocal
set "BASE=https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST"
set "DEST=%~dp0..\Data\BodyParts3D"
if not exist "%DEST%" mkdir "%DEST%"
cd /d "%DEST%" || goto :err
curl -L --fail -o partof_element_parts.txt "%BASE%/partof_element_parts.txt" || goto :err
curl -L --fail -o partof_BP3D_4.0_obj_99.zip "%BASE%/partof_BP3D_4.0_obj_99.zip" || goto :err
tar -xf partof_BP3D_4.0_obj_99.zip || goto :err
echo Source: %BASE% > provenance.txt
echo Date: %DATE% >> provenance.txt
echo Licence: CC BY 4.0 >> provenance.txt
certutil -hashfile partof_element_parts.txt SHA256 >> provenance.txt
certutil -hashfile partof_BP3D_4.0_obj_99.zip SHA256 >> provenance.txt
echo.
echo Termine. Vous pouvez lancer Lancer.bat
pause
exit /b 0
:err
echo.
echo ECHEC du telechargement ou de la decompression.
pause
exit /b 1
