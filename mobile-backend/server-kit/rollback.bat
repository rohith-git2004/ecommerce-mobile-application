@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"
echo ===== EuroCloud mobile API - ROLLBACK to the previous dist =====

net session >nul 2>&1
if errorlevel 1 (
  echo Please right-click this file and choose Run as administrator.
  pause
  exit /b 1
)
set "LAST="
for /f "delims=" %%d in ('dir /b /ad /o-n "backup\dist-2*" 2^>nul') do if not defined LAST set "LAST=%%d"
if not defined LAST (
  echo No backup found in the backup folder.
  pause
  exit /b 1
)
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmmss"') do set STAMP=%%i
echo Restoring backup\%LAST%
net stop mobile-api >nul 2>nul
if exist dist move "dist" "backup\failed-%STAMP%" >nul
move "backup\%LAST%" "dist" >nul
net start mobile-api >nul
echo.
node healthcheck.js
echo.
pause
