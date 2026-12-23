@echo off
setlocal
cd /d "%~dp0"
echo ===== EuroCloud mobile API - ONE-TIME server setup =====
echo Folder: %CD%

net session >nul 2>&1
if errorlevel 1 (
  echo Please right-click this file and choose Run as administrator.
  pause
  exit /b 1
)

if not exist "dist\main.js" (
  echo dist\main.js not found. Extract the release zip into this folder first ^(you must see a dist folder here^).
  pause
  exit /b 1
)
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install Node.js 20 LTS from nodejs.org then run this file again.
  pause
  exit /b 1
)
for /f "delims=" %%i in ('where node') do if not defined NODEEXE set NODEEXE=%%i
set NSSM=C:\nssm\win64\nssm.exe
if not exist "%NSSM%" (
  echo NSSM not found at %NSSM%. Download it from nssm.cc and unzip so that file exists, then run this again.
  pause
  exit /b 1
)

echo.
if exist "node_modules\@nestjs\core\package.json" (
  echo [1/4] Packages already in node_modules - skipping npm install.
) else (
  echo [1/4] Installing packages ^(production only^)...
  call npm install --omit=dev
  if errorlevel 1 goto fail
  copy /y package.json package.installed.json >nul
)

echo.
if exist ".env" (
  echo [2/4] .env already exists - keeping it.
) else (
  echo [2/4] Creating .env - type the values of THIS server
  set /p DBSERVER=Database server address [localhost]: 
  set /p DBPORT=Database port [1433]: 
  set /p DBNAME=Database name [FAGEuroCloud]: 
  set /p DBUSER=Database login: 
  set /p DBPASS=Database password: 
  set /p APIPORT=API port [3000]: 
  node make-env.js
  if errorlevel 1 goto fail
  set DBPASS=
  echo .env created with a new random JWT secret. You can edit it later with Notepad.
)

echo.
echo [3/4] Windows service "mobile-api"
if not exist logs mkdir logs
sc query mobile-api >nul 2>nul
if errorlevel 1 "%NSSM%" install mobile-api "%NODEEXE%" "dist\main.js"
"%NSSM%" set mobile-api Application "%NODEEXE%"
"%NSSM%" set mobile-api AppParameters "dist\main.js"
"%NSSM%" set mobile-api AppDirectory "%CD%"
"%NSSM%" set mobile-api Start SERVICE_AUTO_START
"%NSSM%" set mobile-api AppStdout "%CD%\logs\out.log"
"%NSSM%" set mobile-api AppStderr "%CD%\logs\err.log"
"%NSSM%" set mobile-api AppRotateFiles 1
"%NSSM%" set mobile-api AppRotateOnline 1
"%NSSM%" set mobile-api AppRotateBytes 5242880
"%NSSM%" set mobile-api AppRestartDelay 5000
net stop mobile-api >nul 2>nul
net start mobile-api
if errorlevel 1 goto fail

echo.
echo [4/4] Checking the API...
node healthcheck.js
if errorlevel 1 goto fail
echo.
echo The first start reads the whole database. Ready when logs\out.log shows:  Data 'transactions' loaded
goto done

:fail
echo.
echo SOMETHING FAILED - read the message above and logs\err.log.
:done
echo.
pause
