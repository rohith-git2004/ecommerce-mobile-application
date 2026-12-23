@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"
echo ===== EuroCloud mobile API - UPDATE dist =====
echo Folder: %CD%

net session >nul 2>&1
if errorlevel 1 (
  echo Please right-click this file and choose Run as administrator.
  pause
  exit /b 1
)
sc query mobile-api >nul 2>nul
if errorlevel 1 (
  echo Service mobile-api not found. Run setup-server.bat first.
  pause
  exit /b 1
)

rem ---- which zip? (1) typed path  (2) newest in incoming\  (3) newest in this folder
set "ZIP=%~1"
if not defined ZIP for /f "delims=" %%f in ('dir /b /o-d "incoming\mobile-api-dist-*.zip" 2^>nul') do if not defined ZIP set "ZIP=incoming\%%f"
if not defined ZIP for /f "delims=" %%f in ('dir /b /o-d "mobile-api-dist-*.zip" 2^>nul') do if not defined ZIP set "ZIP=%%f"
if not defined ZIP (
  echo No zip found. Put mobile-api-dist-....zip in the folder  %CD%\incoming  and run this again.
  pause
  exit /b 1
)
echo Using: %ZIP%

for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmmss"') do set STAMP=%%i

rem ---- 1. unpack to a temp folder first (the service keeps running, so downtime is only a few seconds)
if exist "incoming\_extract" rmdir /s /q "incoming\_extract"
if not exist incoming mkdir incoming
powershell -NoProfile -Command "Expand-Archive -LiteralPath '%ZIP%' -DestinationPath 'incoming\_extract' -Force"
if not exist "incoming\_extract\dist\main.js" (
  echo This zip has no dist\main.js - wrong file. Nothing was changed.
  rmdir /s /q "incoming\_extract" 2>nul
  pause
  exit /b 1
)

rem ---- 2. stop, keep the old dist as a backup, put the new dist in
echo Stopping service...
net stop mobile-api >nul 2>nul
if not exist backup mkdir backup
if exist dist move "dist" "backup\dist-%STAMP%" >nul
move "incoming\_extract\dist" "dist" >nul
if exist "incoming\_extract\package.json" copy /y "incoming\_extract\package.json" package.json >nul
if exist "incoming\_extract\package-lock.json" copy /y "incoming\_extract\package-lock.json" package-lock.json >nul
rmdir /s /q "incoming\_extract" 2>nul

rem ---- 3. packages: only when package.json changed since the last install
fc /b package.json package.installed.json >nul 2>nul
if errorlevel 1 (
  echo package.json changed - installing packages...
  call npm install --omit=dev
  if errorlevel 1 goto fail
  copy /y package.json package.installed.json >nul
) else (
  echo Packages unchanged - skipping npm install.
)

rem ---- 4. keep only the 5 newest backups
powershell -NoProfile -Command "Get-ChildItem backup -Directory | Sort-Object Name -Descending | Select-Object -Skip 5 | Remove-Item -Recurse -Force"

rem ---- 5. start and check
echo Starting service...
net start mobile-api >nul
echo.
node healthcheck.js
if errorlevel 1 goto fail

if not exist "incoming\done" mkdir "incoming\done"
move /y "%ZIP%" "incoming\done\" >nul 2>nul
echo.
echo UPDATE DONE. The .env was not touched. Old dist saved in backup\dist-%STAMP%
goto done

:fail
echo.
echo UPDATE FAILED - the new dist did not start. Read logs\err.log
echo To go back to the previous version run:  rollback.bat
:done
echo.
pause
