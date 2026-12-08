@echo off
rem Uruchamia gotowa aplikacje z folderu publish (kopiowany tam przez ZBUDUJ-EXE.bat).
rem Wypisuje adresy dla tego komputera i dla telefonow w tej samej sieci Wi-Fi, otwiera przegladarke.
rem Zamkniecie tego okna zatrzymuje aplikacje.
setlocal
title System kluczykowy - aplikacja
rem Konfiguracja (appsettings.Production.json, cert.pfx) jest czytana z biezacego folderu.
cd /d "%~dp0"
set "ASPNETCORE_ENVIRONMENT=Production"

if not exist "AngularApp1.Server.exe" goto :no_exe
if not exist "appsettings.Production.json" goto :no_config

echo.
echo === System kluczykowy ===
echo.
echo Na tym komputerze:        https://localhost:5001
rem Najpierw adresy kart z brama domyslna (Wi-Fi / Ethernet), bez kart wirtualnych (WSL, Hyper-V, Docker).
powershell -NoProfile -Command "$skip = { param($a) $a -like '127.*' -or $a -like '169.254.*' }; $ips = Get-NetIPConfiguration -ErrorAction SilentlyContinue | Where-Object { $_.IPv4DefaultGateway } | ForEach-Object { $_.IPv4Address.IPAddress } | Where-Object { -not (& $skip $_) } | Select-Object -Unique; if (-not $ips) { $ips = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { -not (& $skip $_.IPAddress) } | Select-Object -ExpandProperty IPAddress -Unique }; if (-not $ips) { Write-Host 'Telefon w sieci Wi-Fi:    nie znaleziono adresu IP - sprawdz polaczenie z siecia' } else { foreach ($ip in $ips) { Write-Host ('Telefon w sieci Wi-Fi:    https://' + $ip + ':5001') } }"
echo.
echo Telefon pokaze ostrzezenie o certyfikacie - zaakceptuj je raz.
echo Adres IP komputera moze sie zmienic po restarcie routera - sprawdzaj go tutaj.
echo Zamkniecie tego okna zatrzymuje aplikacje.
echo.

rem W tle: gdy aplikacja zacznie nasluchiwac na porcie 5001 (max 60 s), otworz przegladarke.
start "" /min powershell -NoProfile -WindowStyle Hidden -Command "for ($i = 0; $i -lt 60; $i++) { try { $c = New-Object Net.Sockets.TcpClient('localhost', 5001); $c.Close(); Start-Process 'https://localhost:5001'; exit } catch { Start-Sleep -Seconds 1 } }"

AngularApp1.Server.exe
echo.
echo Aplikacja zostala zatrzymana - komunikat wyzej.
goto :end

:no_exe
echo [BLAD] Nie ma AngularApp1.Server.exe w tym folderze. Zbuduj aplikacje skryptem ZBUDUJ-EXE.bat.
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
