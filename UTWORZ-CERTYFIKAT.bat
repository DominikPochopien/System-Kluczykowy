@echo off
rem Tworzy publish\cert.pfx (certyfikat HTTPS dla telefonow w sieci Wi-Fi). Haslo podajesz interaktywnie.
rem Wymaga .NET SDK - uruchom na komputerze deweloperskim i skopiuj cert.pfx razem z folderem publish.
title System kluczykowy - certyfikat HTTPS
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\utworz-certyfikat.ps1"
echo.
pause
