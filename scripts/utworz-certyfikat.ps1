# Eksportuje certyfikat deweloperski ASP.NET Core do publish\cert.pfx (HTTPS dla telefonow w sieci Wi-Fi).
# Wymaga .NET SDK (dotnet dev-certs) - uruchamiasz go na komputerze deweloperskim i kopiujesz cert.pfx
# razem z folderem publish. Haslo wpisujesz Ty - skrypt nigdzie go nie zapisuje.
$ErrorActionPreference = 'Stop'

$Root    = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Publish = Join-Path $Root 'publish'
$Cert    = Join-Path $Publish 'cert.pfx'

Write-Host ''
Write-Host '=== Certyfikat HTTPS dla aplikacji (publish\cert.pfx) ===' -ForegroundColor Cyan
Write-Host ''

if (-not (Get-Command dotnet -ErrorAction SilentlyContinue)) {
    Write-Host 'Nie znaleziono polecenia dotnet. Ten skrypt wymaga .NET SDK.' -ForegroundColor Red
    Write-Host 'Utworz certyfikat na komputerze deweloperskim i skopiuj cert.pfx do folderu publish.' -ForegroundColor Red
    exit 1
}

if (Test-Path $Cert) {
    $answer = Read-Host "Plik $Cert juz istnieje. Nadpisac? (t/n)"
    if ($answer -notmatch '^[tTyY]') { Write-Host 'Przerwano - certyfikat bez zmian.'; exit 0 }
}

function Read-PlainPassword([string] $prompt) {
    $secure = Read-Host $prompt -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

$password = Read-PlainPassword 'Wpisz haslo do certyfikatu (nie bedzie widoczne)'
if ([string]::IsNullOrWhiteSpace($password) -or $password.Length -lt 8) {
    Write-Host 'Haslo musi miec min. 8 znakow.' -ForegroundColor Red
    exit 1
}
if ($password -match '["\\]') {
    Write-Host 'Haslo nie moze zawierac cudzyslowu ani ukosnika \ (psuja zapis w pliku JSON).' -ForegroundColor Red
    exit 1
}
$repeat = Read-PlainPassword 'Powtorz haslo'
if ($password -ne $repeat) {
    Write-Host 'Hasla sie roznia.' -ForegroundColor Red
    exit 1
}

New-Item -ItemType Directory -Force $Publish | Out-Null

# Tworzy certyfikat deweloperski, jesli go nie ma, i eksportuje go z kluczem prywatnym.
& dotnet dev-certs https -ep $Cert -p $password
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $Cert)) {
    Write-Host 'Nie udalo sie utworzyc certyfikatu - szczegoly wyzej.' -ForegroundColor Red
    exit 1
}

Write-Host ''
Write-Host "Utworzono: $Cert" -ForegroundColor Green
Write-Host ''
Write-Host 'WAZNE: to samo haslo wpisz w publish\appsettings.Production.json:' -ForegroundColor Yellow
Write-Host '  "Kestrel": { "Endpoints": { "Https": { "Certificate": { "Path": "cert.pfx", "Password": "<to haslo>" } } } }'
Write-Host ''
Write-Host 'Certyfikat jest wystawiony na "localhost" - telefon pokaze ostrzezenie, zaakceptuj je raz.'
Write-Host 'Nie wysylaj cert.pfx nikomu i nie dodawaj go do repozytorium (jest w .gitignore).'
