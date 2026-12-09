@echo off
rem Tryb programowania: API (dotnet run) + frontend (ng serve z automatycznym odswiezaniem).
rem Otwiera dwa okna i przegladarke na https://localhost:4200, gdy frontend zacznie odpowiadac.
setlocal
title System kluczykowy - DEV
cd /d "%~dp0"

where dotnet >nul 2>&1
if errorlevel 1 goto :no_dotnet
where npm >nul 2>&1
if errorlevel 1 goto :no_npm

rem Bez node_modules najpierw instalujemy paczki (npm ci) - pierwszy start trwa wtedy dluzej.
set "FRONT_CMD=npm start"
set "MAX_WAIT=60"
if not exist "system-kluczykowy-web\node_modules\" set "FRONT_CMD=npm ci && npm start"
if not exist "system-kluczykowy-web\node_modules\" set "MAX_WAIT=300"

echo.
echo === System kluczykowy - tryb programowania ===
echo.
echo Otwieram okna:
echo   API       - dotnet run --launch-profile api   (https://localhost:7181)
echo   Frontend  - npm start                       (https://localhost:4200)
if "%MAX_WAIT%"=="300" echo               najpierw npm ci - brak node_modules, to potrwa kilka minut
echo.
echo Zamkniecie okna API albo Frontend zatrzymuje te czesc aplikacji.
echo.

start "System kluczykowy - API" /D "%~dp0SystemKluczykowy.Api" cmd /k dotnet run --launch-profile api
start "System kluczykowy - Frontend" /D "%~dp0system-kluczykowy-web" cmd /k "%FRONT_CMD%"

echo Czekam, az frontend zacznie odpowiadac (max %MAX_WAIT% s)...
set /a WAITED=0
:wait_loop
curl -sk -o nul --max-time 2 https://localhost:4200/ >nul 2>&1
if not errorlevel 1 goto :ready
set /a WAITED+=2
if %WAITED% geq %MAX_WAIT% goto :timeout
rem ping zamiast timeout - timeout nie dziala, gdy wejscie jest przekierowane
ping -n 3 127.0.0.1 >nul
goto :wait_loop

:ready
echo Frontend dziala - otwieram https://localhost:4200
start "" https://localhost:4200
goto :end

:timeout
echo.
echo [UWAGA] Frontend nie odpowiedzial w ciagu %MAX_WAIT% s.
echo Sprawdz okno "Frontend". Otwieram przegladarke - jesli strona sie nie laduje, odswiez ja za chwile.
start "" https://localhost:4200
goto :end

:no_dotnet
echo [BLAD] Nie znaleziono polecenia dotnet. Zainstaluj .NET SDK 10: https://dotnet.microsoft.com/download
goto :end

:no_npm
echo [BLAD] Nie znaleziono polecenia npm. Zainstaluj Node.js LTS: https://nodejs.org
goto :end

:end
echo.
echo To okno mozesz zamknac.
pause
endlocal
