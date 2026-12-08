<#
.SYNOPSIS
    Eksport tabel cars i car_logs z lokalnej bazy (system_kluczykowy) do plików CSV.

.DESCRIPTION
    Eksportuje TYLKO dane – schemat w Supabase tworzy migracja EF (InitialCreate).
    Tabeli users nie eksportujemy: przed etapem 4 konta były wpisane w kod, a w nowej
    bazie konto admin tworzy seed (Seed__AdminPassword).

    Lista kolumn jest jawna i odpowiada modelowi AppDbContext po etapie 4
    (Migrations/20261208200627_InitialCreate.cs). Nazwy kolumn w lokalnej bazie są
    takie same (etap 4 ich nie zmieniał), więc eksport ich nie przemianowuje.

      cars:     "Id","Brand","Model","Registration","KeyNumber","QrCode","Status",
                "HeldBy","TakenAt","ReturnedBy","ReturnedAt","LostAt","LostBy","Note"
      car_logs: id, carid, username, action, timestamp, note

    Kolumna xmin (token współbieżności Car.Version) to kolumna systemowa PostgreSQL –
    nie eksportujemy jej, Supabase nadaje własne wartości.
    Kolumny IsDeleted w obecnym modelu NIE MA (etap 3/4 wybrał blokadę usuwania klucza
    z historią zamiast usuwania miękkiego). Gdyby lokalna baza miała kolumny spoza listy,
    skrypt je wypisze jako ostrzeżenie i pominie.

    Dane NIE są tu przekształcane – mapowanie starych wpisów (np. RETURN z notatką
    "Automatyczny zwrot przy przejęciu przez …" → FORCE_RETURN) robi import_supabase.ps1.

    Pliki CSV zawierają dane osobowe (loginy, godziny pobrań kluczy) – domyślnie trafiają
    POZA repozytorium (%USERPROFILE%\kluczyki-export). Nie commituj ich.

    Hasło: ze zmiennej PGPASSWORD (jeśli ją ustawisz) albo wpisywane interaktywnie.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File docs\supabase\export_local.ps1
#>
[CmdletBinding()]
param(
    [string]$DbHost = 'localhost',
    [int]$Port = 5432,
    [string]$Database = 'system_kluczykowy',
    [string]$User = 'postgres',
    [string]$OutDir = (Join-Path $env:USERPROFILE 'kluczyki-export'),
    # Pełna ścieżka do psql.exe, jeśli nie ma go w PATH.
    [string]$PsqlPath
)

$ErrorActionPreference = 'Stop'

function Find-Psql([string]$explicitPath) {
    if ($explicitPath) {
        if (-not (Test-Path $explicitPath)) { throw "Nie znaleziono psql: $explicitPath" }
        return $explicitPath
    }
    $cmd = Get-Command psql -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    $found = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\psql.exe' -ErrorAction SilentlyContinue |
        Sort-Object FullName -Descending | Select-Object -First 1
    if ($found) { return $found.FullName }
    throw 'Nie znaleziono psql.exe. Dodaj folder bin PostgreSQL do PATH albo podaj -PsqlPath.'
}

function Get-DbPassword([string]$prompt) {
    if ($env:PGPASSWORD) {
        Write-Host 'Używam hasła ze zmiennej PGPASSWORD.'
        return $env:PGPASSWORD
    }
    $secure = Read-Host -Prompt $prompt -AsSecureString
    return [System.Net.NetworkCredential]::new('', $secure).Password
}

# Plik SQL dla psql musi być w UTF-8 BEZ BOM (BOM psuje pierwszą instrukcję).
function Write-SqlFile([string]$path, [string]$text) {
    [System.IO.File]::WriteAllText($path, $text, (New-Object System.Text.UTF8Encoding $false))
}

function Invoke-Psql([string]$psql, [string[]]$arguments) {
    & $psql -X -v ON_ERROR_STOP=1 @arguments
    if ($LASTEXITCODE -ne 0) { throw "psql zakończył się błędem (kod $LASTEXITCODE)." }
}

$psql = Find-Psql $PsqlPath
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

# Połączenie przez zmienne środowiskowe libpq – hasło nie trafia do linii poleceń.
$envNames = 'PGHOST', 'PGPORT', 'PGDATABASE', 'PGUSER', 'PGPASSWORD', 'PGCLIENTENCODING', 'PGSSLMODE'
$savedEnv = @{}
foreach ($name in $envNames) { $savedEnv[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }

$password = Get-DbPassword "Hasło użytkownika $User do lokalnej bazy $Database"
$sqlFile = Join-Path $OutDir '_export.sql'

try {
    $env:PGHOST = $DbHost
    $env:PGPORT = "$Port"
    $env:PGDATABASE = $Database
    $env:PGUSER = $User
    $env:PGPASSWORD = $password
    $env:PGCLIENTENCODING = 'UTF8'   # polskie znaki w CSV
    $env:PGSSLMODE = 'prefer'

    # --- 1. Kontrola schematu: czy są wszystkie oczekiwane kolumny -------------------
    $expected = @"
(values ('cars','Id'),('cars','Brand'),('cars','Model'),('cars','Registration'),('cars','KeyNumber'),
        ('cars','QrCode'),('cars','Status'),('cars','HeldBy'),('cars','TakenAt'),('cars','ReturnedBy'),
        ('cars','ReturnedAt'),('cars','LostAt'),('cars','LostBy'),('cars','Note'),
        ('car_logs','id'),('car_logs','carid'),('car_logs','username'),('car_logs','action'),
        ('car_logs','timestamp'),('car_logs','note')) as e(t, c)
"@
    $missing = & $psql -X -tA -c "select e.t || '.' || e.c from $expected where not exists (select 1 from information_schema.columns ic where ic.table_schema = 'public' and ic.table_name = e.t and ic.column_name = e.c)"
    if ($LASTEXITCODE -ne 0) { throw 'Nie udało się połączyć z lokalną bazą (sprawdź hasło, host, nazwę bazy).' }
    if ($missing) {
        throw "W lokalnej bazie brakuje kolumn: $($missing -join ', '). Sprawdź schemat w pgAdmin i dopasuj listy kolumn w skryptach."
    }

    $extra = & $psql -X -tA -c "select ic.table_name || '.' || ic.column_name from information_schema.columns ic where ic.table_schema = 'public' and ic.table_name in ('cars','car_logs') and not exists (select 1 from $expected where e.t = ic.table_name and e.c = ic.column_name)"
    if ($extra) {
        Write-Warning "Te kolumny lokalnej bazy NIE zostaną wyeksportowane (nie ma ich w nowym modelu): $($extra -join ', ')"
    }

    # --- 2. Eksport ------------------------------------------------------------------
    # \copy musi się mieścić w jednej linii. Czas w UTC (aplikacja zapisuje UTC),
    # kolumny timestamptz w CSV mają jawne przesunięcie "+00".
    # counts.csv = liczba wierszy w lokalnej bazie, import porówna ją z Supabase.
    $exportSql = @'
set timezone = 'UTC';
\copy (select "Id", "Brand", "Model", "Registration", "KeyNumber", "QrCode", "Status", "HeldBy", "TakenAt", "ReturnedBy", "ReturnedAt", "LostAt", "LostBy", "Note" from public.cars order by "Id") to 'cars.csv' with (format csv, header true, encoding 'UTF8')
\copy (select id, carid, username, action, "timestamp", note from public.car_logs order by id) to 'car_logs.csv' with (format csv, header true, encoding 'UTF8')
\copy (select 'cars' as table_name, count(*) as row_count from public.cars union all select 'car_logs', count(*) from public.car_logs) to 'counts.csv' with (format csv, header true)
\echo
\echo 'Akcje w car_logs (lokalnie):'
select action, count(*) from public.car_logs group by action order by action;
\echo 'Wpisy RETURN, które import zamieni na FORCE_RETURN:'
select count(*) as stare_przejecia from public.car_logs where upper(trim(action)) = 'RETURN' and note ~ '^Automatyczny zwrot przy przej.ciu przez ';
\echo 'Statusy w cars (lokalnie):'
select "Status", count(*) from public.cars group by "Status" order by 1;
\echo 'Wpisy historii bez istniejącego klucza (import je zatrzyma albo pominie z -SkipOrphanLogs):'
select l.carid, count(*) from public.car_logs l where not exists (select 1 from public.cars c where c."Id" = l.carid) group by l.carid order by 1;
'@
    Write-SqlFile $sqlFile $exportSql

    # \copy zapisuje ścieżki względem bieżącego folderu psql → uruchamiamy w $OutDir.
    Push-Location $OutDir
    try { Invoke-Psql $psql @('-f', $sqlFile) } finally { Pop-Location }

    Write-Host ''
    Write-Host "Gotowe. Pliki w: $OutDir" -ForegroundColor Green
    Get-ChildItem $OutDir -Filter *.csv | Format-Table Name, Length, LastWriteTime -AutoSize
    Write-Host 'Te pliki zawierają dane osobowe – nie wrzucaj ich do repozytorium, usuń po imporcie.'
}
finally {
    Remove-Item $sqlFile -ErrorAction SilentlyContinue
    foreach ($name in $envNames) { [Environment]::SetEnvironmentVariable($name, $savedEnv[$name], 'Process') }
    $password = $null
}
