# Laczy aplikacje (tryb DEV) z baza w Supabase i tworzy tabele (dotnet ef database update).
#
# Pyta o host poolera, uzytkownika i haslo. Connection string zapisuje WYLACZNIE w user-secrets
# (profil uzytkownika Windows, poza repozytorium). W repo nie ma zadnego hosta, identyfikatora
# projektu ani hasla: jesli polaczenie bylo juz ustawione, Enter zostawia obecny host
# i uzytkownika odczytane z user-secrets - skrypt nie wypisuje ich na ekranie.
# Dziala dla dowolnego projektu Supabase (Connect -> Session pooler).
$ErrorActionPreference = 'Stop'

$Root   = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Server = Join-Path $Root 'SystemKluczykowy.Api'
$SecretKey = 'ConnectionStrings:DefaultConnection'

function Read-PlainSecret([string] $prompt) {
    $secure = Read-Host $prompt -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

# Wartosc jednego parametru z connection stringa Npgsql (np. Host, Username).
function Get-ConnectionPart([string] $connectionString, [string[]] $names) {
    foreach ($part in $connectionString -split ';') {
        $pair = $part -split '=', 2
        if ($pair.Count -eq 2 -and $names -contains $pair[0].Trim()) { return $pair[1].Trim() }
    }
    return ''
}

# Pyta o wartosc; Enter = wartosc domyslna (bez wypisywania jej na ekranie).
function Read-Value([string] $label, [string] $example, [string] $default) {
    if ($default) {
        $answer = Read-Host "$label [Enter = zostaw obecny z user-secrets]"
        if ([string]::IsNullOrWhiteSpace($answer)) { return $default }
    } else {
        $answer = Read-Host "$label (np. $example)"
    }
    return $answer.Trim()
}

if (-not (Get-Command dotnet -ErrorAction SilentlyContinue)) {
    Write-Host 'Nie znaleziono polecenia dotnet. Zainstaluj .NET SDK 10: https://dotnet.microsoft.com/download' -ForegroundColor Red
    exit 1
}

Write-Host ''
Write-Host '=== Polaczenie z Supabase (tryb DEV) ===' -ForegroundColor Cyan
Write-Host ''
Write-Host 'Dane znajdziesz w Supabase: przycisk Connect -> Session pooler (port 5432).'
Write-Host 'Haslo do bazy: Project Settings -> Database -> Reset database password.'
Write-Host ''

# Obecny connection string (jesli jest) - tylko jako zrodlo wartosci domyslnych, nie jest wypisywany.
$defaultHost = ''
$defaultUser = ''
$current = $null
try {
    $current = & dotnet user-secrets list --project $Server 2>$null |
        Where-Object { $_ -like "$SecretKey = *" } | Select-Object -First 1
} catch { $current = $null }
if ($current) {
    $currentCs   = $current.Substring("$SecretKey = ".Length)
    $defaultHost = Get-ConnectionPart $currentCs @('Host', 'Server')
    $defaultUser = Get-ConnectionPart $currentCs @('Username', 'User Id', 'User ID', 'User', 'UserName')
    $currentCs = $null
    $current = $null
}

$hostName = Read-Value 'Host poolera' 'aws-0-eu-central-1.pooler.supabase.com' $defaultHost
$userName = Read-Value 'Uzytkownik' 'postgres.<PROJECT-REF>' $defaultUser

if ([string]::IsNullOrWhiteSpace($hostName) -or [string]::IsNullOrWhiteSpace($userName)) {
    Write-Host 'Nie podano hosta albo uzytkownika.' -ForegroundColor Red
    exit 1
}
if ($hostName -match '[;"''\s]' -or $userName -match '[;"''\s]') {
    Write-Host 'Host i uzytkownik nie moga zawierac spacji, srednika ani cudzyslowu.' -ForegroundColor Red
    exit 1
}
if ($hostName -like 'db.*.supabase.co') {
    Write-Host 'To adres polaczenia bezposredniego (tylko IPv6). Uzyj hosta z Connect -> Session pooler (*.pooler.supabase.com).' -ForegroundColor Red
    exit 1
}
if ($hostName -notlike '*.pooler.supabase.com') {
    Write-Host 'Uwaga: host nie wyglada na Session pooler Supabase (*.pooler.supabase.com) - sprawdz go, jesli polaczenie sie nie uda.' -ForegroundColor Yellow
}
if ($userName -notlike 'postgres.*') {
    Write-Host 'Uwaga: uzytkownik w Session pooler ma zwykle postac postgres.<PROJECT-REF>.' -ForegroundColor Yellow
}

$pass = Read-PlainSecret 'Wklej haslo do bazy (nie bedzie widoczne) i nacisnij Enter'
if ([string]::IsNullOrWhiteSpace($pass)) { Write-Host 'Nie podano hasla.' -ForegroundColor Red; exit 1 }
if ($pass -match '[;"'']') {
    Write-Host 'Haslo zawiera srednik lub cudzyslow - to psuje tekst polaczenia.' -ForegroundColor Red
    Write-Host 'Wygeneruj w Supabase nowe haslo (same litery i cyfry) i uruchom skrypt ponownie.' -ForegroundColor Red
    exit 1
}

$cs = "Host=$hostName;Port=5432;Database=postgres;Username=$userName;Password=$pass;SSL Mode=Require;Maximum Pool Size=10"
$pass = $null

Set-Location $Server

Write-Host ''
Write-Host '[1/3] Zapisuje polaczenie w user-secrets (poza repozytorium)...' -ForegroundColor Cyan
& dotnet user-secrets set $SecretKey "$cs" | Out-Null
$saved = $LASTEXITCODE
$cs = $null
if ($saved -ne 0) { Write-Host 'Nie udalo sie zapisac user-secrets.' -ForegroundColor Red; exit 1 }
Write-Host '      OK'

Write-Host '[2/3] Przywracam narzedzie dotnet-ef (dotnet-tools.json)...' -ForegroundColor Cyan
& dotnet tool restore | Out-Null
if ($LASTEXITCODE -ne 0) { Write-Host 'dotnet tool restore nie powiodl sie.' -ForegroundColor Red; exit 1 }
Write-Host '      OK'

Write-Host '[3/3] Tworze / aktualizuje tabele w Supabase (dotnet ef database update)...' -ForegroundColor Cyan
& dotnet ef database update
if ($LASTEXITCODE -ne 0) {
    Write-Host ''
    Write-Host 'Tworzenie tabel nie powiodlo sie. Najczestsze przyczyny: zle haslo, host albo uzytkownik.' -ForegroundColor Red
    Write-Host 'Sprawdz dane w Supabase (Connect -> Session pooler) i uruchom skrypt ponownie.' -ForegroundColor Red
    exit 1
}

Write-Host ''
Write-Host 'GOTOWE! Tabele sa w Supabase, aplikacja w trybie DEV laczy sie z ta baza.' -ForegroundColor Green
Write-Host 'Przy pierwszym polaczeniu uruchom w Supabase SQL Editor plik docs\supabase\01_security.sql (RLS).' -ForegroundColor Green
Write-Host 'Start aplikacji: URUCHOM-DEV.bat w katalogu glownym.' -ForegroundColor Green
