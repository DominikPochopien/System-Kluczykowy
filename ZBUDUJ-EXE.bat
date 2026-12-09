@echo off
rem Buduje gotowa aplikacje: publish\SystemKluczykowy.Api.exe (API + Angular w wwwroot).
rem --self-contained: w folderze jest cale srodowisko .NET, wiec .exe dziala bez zainstalowanego .NET.
rem dotnet publish sam buduje Angulara (projekt system-kluczykowy-web.esproj) i kopiuje go do wwwroot.
rem Lokalne pliki uzytkownika w publish\ (appsettings.Production.json, cert.pfx) NIE sa nadpisywane:
rem publikujemy do publish-tmp\ i kopiujemy z ich pominieciem.
setlocal
title System kluczykowy - budowanie EXE
cd /d "%~dp0"

set "OUT=%~dp0publish"
set "TMP_OUT=%~dp0publish-tmp"

where dotnet >nul 2>&1
if errorlevel 1 goto :no_dotnet
where npm >nul 2>&1
if errorlevel 1 goto :no_npm

tasklist /FI "IMAGENAME eq SystemKluczykowy.Api.exe" 2>nul | find /I "SystemKluczykowy.Api.exe" >nul
if not errorlevel 1 goto :app_running

echo.
echo === Budowanie publish\SystemKluczykowy.Api.exe ===
echo.

if exist "system-kluczykowy-web\node_modules\" goto :publish
echo [1/3] Brak node_modules - instaluje paczki frontendu: npm ci
pushd "system-kluczykowy-web"
call npm ci
if errorlevel 1 (
    popd
    goto :fail
)
popd

:publish
echo [2/3] dotnet publish - Release, win-x64, self-contained; buduje tez Angulara
if exist "%TMP_OUT%" rd /s /q "%TMP_OUT%"
dotnet publish SystemKluczykowy.Api -c Release -r win-x64 --self-contained -o "%TMP_OUT%"
if errorlevel 1 goto :fail

rem Angular musi byc w wwwroot razem z manifestem staticwebassets - MapStaticAssets serwuje
rem tylko pliki z manifestu, wiec reczne dokopiowanie dist\ nie wystarczy.
if not exist "%TMP_OUT%\wwwroot\index.html" goto :no_frontend
if not exist "%TMP_OUT%\SystemKluczykowy.Api.staticwebassets.endpoints.json" goto :no_frontend

echo [3/3] Kopiuje do publish\ - bez appsettings.Production.json i cert.pfx
if not exist "%OUT%" mkdir "%OUT%"
rem Stary frontend usuwamy, zeby nie zostawaly pliki z poprzednich buildow.
if exist "%OUT%\wwwroot" rd /s /q "%OUT%\wwwroot"
robocopy "%TMP_OUT%" "%OUT%" /E /XF appsettings.Production.json cert.pfx /NFL /NDL /NJH /NJS /NP >nul
rem robocopy: kody 0-7 = sukces, 8 i wiecej = blad
if errorlevel 8 goto :fail
copy /Y "%~dp0scripts\URUCHOM-APLIKACJE.bat" "%OUT%\URUCHOM-APLIKACJE.bat" >nul
if errorlevel 1 goto :fail
rd /s /q "%TMP_OUT%"

if not exist "%OUT%\SystemKluczykowy.Api.exe" goto :fail
if not exist "%OUT%\wwwroot\index.html" goto :fail

echo.
echo Gotowe: %OUT%
echo.
if not exist "%OUT%\appsettings.Production.json" (
    echo [DO ZROBIENIA] Brak publish\appsettings.Production.json - skopiuj wzor:
    echo     copy publish\appsettings.Production.example.json publish\appsettings.Production.json
    echo   i wpisz prawdziwe wartosci - opis w README, sekcja Uruchamianie.
)
if not exist "%OUT%\cert.pfx" (
    echo [DO ZROBIENIA] Brak publish\cert.pfx - uruchom scripts\UTWORZ-CERTYFIKAT.bat - HTTPS dla telefonow.
)
echo Start aplikacji: publish\URUCHOM-APLIKACJE.bat
goto :end

:no_frontend
echo.
echo [BLAD] W publish-tmp\wwwroot nie ma zbudowanego Angulara - index.html albo manifestu.
echo Sprawdz wyzej bledy "ng build" i uruchom recznie w system-kluczykowy-web: npm run build
goto :fail

:app_running
echo.
echo [BLAD] SystemKluczykowy.Api.exe jest uruchomiony. Zamknij okno aplikacji i uruchom skrypt ponownie.
goto :fail

:no_dotnet
echo [BLAD] Nie znaleziono polecenia dotnet. Zainstaluj .NET SDK 10: https://dotnet.microsoft.com/download
goto :fail

:no_npm
echo [BLAD] Nie znaleziono polecenia npm. Zainstaluj Node.js LTS: https://nodejs.org
goto :fail

:fail
echo.
echo [BLAD] Budowanie nie powiodlo sie - szczegoly wyzej.
pause
endlocal
exit /b 1

:end
pause
endlocal
exit /b 0
