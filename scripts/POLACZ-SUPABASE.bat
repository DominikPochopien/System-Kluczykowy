@echo off
rem Laczy aplikacje (tryb DEV) z baza w Supabase: zapisuje connection string w user-secrets
rem (poza repozytorium) i tworzy tabele migracja EF. Host, uzytkownika i haslo podajesz interaktywnie.
title System kluczykowy - polaczenie z Supabase
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0polacz-supabase.ps1"
echo.
pause
