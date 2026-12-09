@echo off
rem Uruchamia gotowa aplikacje z folderu publish (kopiowany tam przez ZBUDUJ-EXE.bat).
rem Wypisuje adres https://<IP komputera>:5001 i otwiera go w przegladarce - ten sam adres dziala na telefonie w tej samej sieci Wi-Fi.
rem Zamkniecie tego okna zatrzymuje aplikacje.
setlocal
title System kluczykowy - aplikacja
rem Konfiguracja (appsettings.Production.json, cert.pfx) jest czytana z biezacego folderu.
cd /d "%~dp0"
set "ASPNETCORE_ENVIRONMENT=Production"

if not exist "SystemKluczykowy.Api.exe" goto :no_exe
if not exist "appsettings.Production.json" goto :no_config

rem Adres IP komputera w sieci lokalnej: najpierw karty z brama domyslna (Wi-Fi / Ethernet),
rem bez kart wirtualnych (WSL, Hyper-V, Docker). PowerShell bez potokow "|", bo jest w for /f.
set "LAN_IP="
for /f "usebackq delims=" %%i in (`powershell -NoProfile -Command "$ok = { $_ -notlike '127.*' -and $_ -notlike '169.254.*' }; $a = @(@((Get-NetIPConfiguration -ErrorAction SilentlyContinue).Where({ $_.IPv4DefaultGateway }).ForEach({ $_.IPv4Address.IPAddress })).Where($ok)); if ($a.Count -eq 0) { $a = @(@((Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue).IPAddress).Where($ok)) }; $a"`) do if not defined LAN_IP set "LAN_IP=%%i"

rem Przegladarka otwiera ten sam adres, ktory wpisujesz na telefonie.
set "APP_URL=https://localhost:5001"
if defined LAN_IP set "APP_URL=https://%LAN_IP%:5001"

echo.
echo === System kluczykowy ===
echo.
if defined LAN_IP (
    echo Adres aplikacji - ten komputer i telefon w tej samej sieci Wi-Fi:
    echo.
    echo     %APP_URL%
    echo.
    echo Rezerwowo, tylko na tym komputerze: https://localhost:5001
) else (
    echo [UWAGA] Nie znaleziono adresu IP w sieci lokalnej - sprawdz polaczenie z Wi-Fi.
    echo Na razie dziala tylko na tym komputerze: https://localhost:5001
)
echo.
echo Przegladarka i telefon pokaza ostrzezenie o certyfikacie - zaakceptuj je raz.
echo Adres IP komputera moze sie zmienic po restarcie routera - sprawdzaj go tutaj.
echo Zamkniecie tego okna zatrzymuje aplikacje.
echo.

rem W tle: gdy aplikacja zacznie nasluchiwac na porcie 5001 (max 60 s), otworz przegladarke na APP_URL.
start "" /min powershell -NoProfile -WindowStyle Hidden -Command "for ($i = 0; $i -lt 60; $i++) { try { $c = New-Object Net.Sockets.TcpClient('localhost', 5001); $c.Close(); Start-Process '%APP_URL%'; exit } catch { Start-Sleep -Seconds 1 } }"

SystemKluczykowy.Api.exe
echo.
echo Aplikacja zostala zatrzymana - komunikat wyzej.
goto :end

:no_exe
echo [BLAD] Nie ma SystemKluczykowy.Api.exe w tym folderze. Zbuduj aplikacje skryptem ZBUDUJ-EXE.bat.
goto :end

:no_config
echo [BLAD] Brak pliku appsettings.Production.json w folderze:
echo   %~dp0
echo Skopiuj wzor appsettings.Production.example.json jako appsettings.Production.json
echo i wpisz prawdziwe wartosci - opis w README, sekcja Uruchamianie.
goto :end

:end
pause
endlocal
