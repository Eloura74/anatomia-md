@echo off
rem Demarre la classe en direct et ouvre la page du professeur (Node.js doit etre installe).
cd /d "%~dp0"
if not exist node_modules call npm ci
if not exist public\index.html call npm run build
node scripts\classe-server.mjs --ouvrir
pause
