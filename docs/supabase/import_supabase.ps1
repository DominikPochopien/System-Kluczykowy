<#
.SYNOPSIS
    Import plików CSV z export_local.ps1 do bazy Supabase (session pooler).

.DESCRIPTION
    Wymagania przed uruchomieniem:
      - schemat utworzony migracją (dotnet ef database update) na docelowej bazie,
      - docs/supabase/01_security.sql już uruchomiony,
      - tabele cars i car_logs w Supabase PUSTE (skrypt to sprawdza i przerywa, jeśli nie).
        Uwaga: aplikacja uruchomiona w trybie Development dodaje przykładowe auta –
        dlatego importujemy na prod ZANIM pierwszy raz wystartuje tam aplikacja.

    Cały import idzie w JEDNEJ transakcji (psql -1): albo wchodzą wszystkie dane,
    albo nic. Kolejność: cars, potem car_logs (klucz obcy car_logs.carid → cars.Id).

    Kolumny (ta sama kolejność co w export_local.ps1, model AppDbContext po etapie 4):
      cars:     "Id","Brand","Model","Registration","KeyNumber","QrCode","Status",
                "HeldBy","TakenAt","ReturnedBy","ReturnedAt","LostAt","LostBy","Note"
      car_logs: id, carid, username, action, timestamp, note

    Mapowanie starych danych (CSV → najpierw tabele tymczasowe, potem INSERT ... SELECT):
      - cars.Status: trim + wielkie litery; dozwolone tylko FREE / IN_USE / LOST
        (inna wartość przerywa import – aplikacja by jej nie odczytała).
      - cars.Model: pusty → "-" (tak zapisuje aplikacja, gdy model nie jest podany).
      - cars.xmin (Version): kolumna systemowa, nie importujemy.
      - IsDeleted: w obecnym modelu nie istnieje (klucza z historią nie da się usunąć),
        więc nie ma czego mapować. Gdyby została dodana później – wszystkie stare
        klucze należy zaimportować jako nieusunięte (false).
      - car_logs.action: trim + wielkie litery. Stary kod przy przejęciu klucza zapisywał
        RETURN z notatką "Automatyczny zwrot przy przejęciu przez <login>". Obecny kod
        zapisuje to jako FORCE_RETURN z notatką = sam login przejmującego (CarStore.
        CloseOpenTakeSession), a historia rozpoznaje przejęcie właśnie po FORCE_RETURN.
        Takie wpisy zamieniamy: action = FORCE_RETURN, note = <login>.
        Username zostaje bez zmian (to poprzedni posiadacz – tak jak w nowym kodzie).
      - Wpisy LOST / FOUND / TAKE / RETURN przechodzą bez zmian. Stare FOUND mogą mieć
        username "system" (stary MarkFound) – zostawiamy, to prawdziwa historia.
      - Wpisy historii, których klucz nie istnieje (stara baza nie miała klucza obcego):
        domyślnie import się zatrzymuje i wypisuje ich carid; z -SkipOrphanLogs są pomijane.
      - Na końcu setval dla sekwencji identity cars."Id" i car_logs.id, żeby nowe
        rekordy nie dostały identyfikatorów, które już istnieją.

    Hasło: ze zmiennej PGPASSWORD (jeśli ją ustawisz) albo wpisywane interaktywnie.
    Host i użytkownika skopiuj z Supabase → Connect → Session pooler.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File docs\supabase\import_supabase.ps1 `
        -PoolerHost aws-X-eu-central-1.pooler.supabase.com -User postgres.<PROJECT-REF>
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$PoolerHost,
    # postgres.<PROJECT-REF> – z panelu Supabase, różni się między dev i prod.
    [Parameter(Mandatory = $true)][string]$User,
    [int]$Port = 5432,
    [string]$Database = 'postgres',
    # Folder z plikami z export_local.ps1.
    [string]$InDir = (Join-Path $env:USERPROFILE 'kluczyki-export'),
    # Pomiń wpisy car_logs wskazujące na nieistniejące auta (zamiast przerywać import).
    [switch]$SkipOrphanLogs,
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

function Write-SqlFile([string]$path, [string]$text) {
    [System.IO.File]::WriteAllText($path, $text, (New-Object System.Text.UTF8Encoding $false))
}

function Invoke-Psql([string]$psql, [string[]]$arguments) {
    & $psql -X -v ON_ERROR_STOP=1 @arguments
    if ($LASTEXITCODE -ne 0) { throw "psql zakończył się błędem (kod $LASTEXITCODE) – nic nie zostało zapisane." }
}

$psql = Find-Psql $PsqlPath

foreach ($file in 'cars.csv', 'car_logs.csv', 'counts.csv') {
    if (-not (Test-Path (Join-Path $InDir $file))) {
        throw "Brak pliku $file w $InDir. Najpierw uruchom export_local.ps1."
    }
}

Write-Host "Import do: $PoolerHost / $Database jako $User" -ForegroundColor Yellow
$confirm = Read-Host 'Czy to właściwy projekt (dev/prod)? Wpisz TAK, aby kontynuować'
if ($confirm -ne 'TAK') { Write-Host 'Przerwano.'; return }

$envNames = 'PGHOST', 'PGPORT', 'PGDATABASE', 'PGUSER', 'PGPASSWORD', 'PGCLIENTENCODING', 'PGSSLMODE'
$savedEnv = @{}
foreach ($name in $envNames) { $savedEnv[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }

$password = Get-DbPassword "Hasło bazy Supabase ($User)"
$sqlFile = Join-Path $InDir '_import.sql'

try {
    $env:PGHOST = $PoolerHost
    $env:PGPORT = "$Port"
    $env:PGDATABASE = $Database
    $env:PGUSER = $User
    $env:PGPASSWORD = $password
    $env:PGCLIENTENCODING = 'UTF8'
    $env:PGSSLMODE = 'require'   # Supabase wymaga SSL

    $importSql = @'
set timezone = 'UTC';

-- 0. Docelowe tabele muszą być puste (ochrona przed podwójnym importem).
do $$
begin
    if exists (select 1 from public.cars) or exists (select 1 from public.car_logs) then
        raise exception 'Tabele cars/car_logs w Supabase nie są puste – import przerwany. Zaimportuj do świeżej bazy.';
    end if;
end $$;

-- 1. Tabele tymczasowe (tekst – walidacja i konwersja dopiero przy INSERT).
create temp table import_cars (
    "Id" text, "Brand" text, "Model" text, "Registration" text, "KeyNumber" text, "QrCode" text,
    "Status" text, "HeldBy" text, "TakenAt" text, "ReturnedBy" text, "ReturnedAt" text,
    "LostAt" text, "LostBy" text, "Note" text
) on commit drop;

create temp table import_car_logs (
    id text, carid text, username text, action text, "timestamp" text, note text
) on commit drop;

\copy import_cars ("Id", "Brand", "Model", "Registration", "KeyNumber", "QrCode", "Status", "HeldBy", "TakenAt", "ReturnedBy", "ReturnedAt", "LostAt", "LostBy", "Note") from 'cars.csv' with (format csv, header true, encoding 'UTF8')
\copy import_car_logs (id, carid, username, action, "timestamp", note) from 'car_logs.csv' with (format csv, header true, encoding 'UTF8')

-- 2. Walidacja statusów.
do $$
declare bad text;
begin
    select string_agg(distinct coalesce("Status", '<NULL>'), ', ') into bad
    from import_cars
    where upper(trim(coalesce("Status", ''))) not in ('FREE', 'IN_USE', 'LOST');
    if bad is not null then
        raise exception 'Nieznane statusy kluczy w cars.csv: %. Popraw je przed importem.', bad;
    end if;
end $$;

-- 3. Wpisy historii bez klucza.
\if :skip_orphans
    \echo 'Pomijam wpisy car_logs bez istniejącego klucza:'
    select carid, count(*) from import_car_logs l
    where not exists (select 1 from import_cars c where c."Id"::int = l.carid::int)
    group by carid order by 1;
    delete from import_car_logs l
    where not exists (select 1 from import_cars c where c."Id"::int = l.carid::int);
\endif

do $$
declare bad text;
begin
    select string_agg(distinct l.carid, ', ') into bad
    from import_car_logs l
    where not exists (select 1 from import_cars c where c."Id"::int = l.carid::int);
    if bad is not null then
        raise exception 'car_logs.csv ma wpisy dla nieistniejących kluczy (carid: %). Uruchom z -SkipOrphanLogs, aby je pominąć.', bad;
    end if;
end $$;

-- Nieznane akcje tylko zgłaszamy (historia je pomija, ale nie psują danych).
do $$
declare bad text;
begin
    select string_agg(distinct coalesce(action, '<NULL>'), ', ') into bad
    from import_car_logs
    where upper(trim(coalesce(action, ''))) not in ('TAKE', 'RETURN', 'FORCE_RETURN', 'LOST', 'FOUND');
    if bad is not null then
        raise notice 'Uwaga: nieznane akcje w car_logs.csv (zaimportowane bez zmian): %', bad;
    end if;
end $$;

-- 4. cars
insert into public.cars ("Id", "Brand", "Model", "Registration", "KeyNumber", "QrCode", "Status",
                         "HeldBy", "TakenAt", "ReturnedBy", "ReturnedAt", "LostAt", "LostBy", "Note")
select "Id"::int, "Brand", coalesce(nullif(trim("Model"), ''), '-'), "Registration", "KeyNumber", "QrCode",
       upper(trim("Status")),
       "HeldBy", "TakenAt"::timestamptz, "ReturnedBy", "ReturnedAt"::timestamptz,
       "LostAt"::timestamptz, "LostBy", "Note"
from import_cars
order by "Id"::int;

-- 5. car_logs, ze starym przejęciem (RETURN + "Automatyczny zwrot przy przejęciu przez X")
--    zamienionym na FORCE_RETURN z notatką = X. Wzorzec "przej.ciu" zamiast "przejęciu",
--    żeby działał niezależnie od kodowania znaku "ę".
insert into public.car_logs (id, carid, username, action, "timestamp", note)
select id::int, carid::int, username,
       case when legacy_takeover then 'FORCE_RETURN' else upper(trim(action)) end,
       "timestamp"::timestamptz,
       case when legacy_takeover
            then nullif(trim(regexp_replace(note, '^Automatyczny zwrot przy przej.ciu przez ', '')), '')
            else note end
from (
    select l.*,
           (upper(trim(l.action)) = 'RETURN'
            and coalesce(l.note, '') ~ '^Automatyczny zwrot przy przej.ciu przez ') as legacy_takeover
    from import_car_logs l
) src
order by id::int;

-- 6. Liczniki identity – następny Id = max + 1 (przy pustej tabeli zostaje 1).
select setval(pg_get_serial_sequence('public.cars', 'Id'),
              coalesce((select max("Id") from public.cars), 1),
              (select max("Id") from public.cars) is not null) as cars_id_seq;
select setval(pg_get_serial_sequence('public.car_logs', 'id'),
              coalesce((select max(id) from public.car_logs), 1),
              (select max(id) from public.car_logs) is not null) as car_logs_id_seq;

-- 7. Podgląd po imporcie (jeszcze w tej samej transakcji).
\echo 'Akcje w car_logs (Supabase):'
select action, count(*) from public.car_logs group by action order by action;
\echo 'Statusy w cars (Supabase):'
select "Status", count(*) from public.cars group by "Status" order by 1;
'@
    Write-SqlFile $sqlFile $importSql

    $skip = if ($SkipOrphanLogs) { 'on' } else { 'off' }
    # -1 = jedna transakcja dla całego pliku; \copy czyta CSV względem bieżącego folderu.
    Push-Location $InDir
    try { Invoke-Psql $psql @('-1', '-v', "skip_orphans=$skip", '-f', $sqlFile) } finally { Pop-Location }

    # --- Zapytania kontrolne (nowe połączenie = widać dane po zatwierdzeniu) ---------
    # Bez cudzysłowów w -c: PowerShell 5.1 gubi je przy przekazywaniu argumentów do psql.
    Write-Host ''
    Write-Host 'Kontrola po imporcie:' -ForegroundColor Cyan
    $remote = @{}
    $rows = & $psql -X -tA -F ',' -c "select 'cars', count(*) from public.cars union all select 'car_logs', count(*) from public.car_logs"
    if ($LASTEXITCODE -ne 0) { throw 'Nie udało się policzyć wierszy w Supabase.' }
    foreach ($row in $rows) { $parts = $row.Split(','); $remote[$parts[0]] = [int]$parts[1] }

    $local = @{}
    Import-Csv (Join-Path $InDir 'counts.csv') | ForEach-Object { $local[$_.table_name] = [int]$_.row_count }

    $csvRows = @{
        'cars'     = @(Import-Csv -Encoding UTF8 (Join-Path $InDir 'cars.csv')).Count
        'car_logs' = @(Import-Csv -Encoding UTF8 (Join-Path $InDir 'car_logs.csv')).Count
    }

    $report = foreach ($table in 'cars', 'car_logs') {
        [pscustomobject]@{
            Tabela         = $table
            'Lokalna baza' = $local[$table]
            'Plik CSV'     = $csvRows[$table]
            'Supabase'     = $remote[$table]
            Zgodne         = ($local[$table] -eq $remote[$table])
        }
    }
    $report | Format-Table -AutoSize

    if ($report | Where-Object { -not $_.Zgodne }) {
        Write-Warning ('Liczby wierszy się różnią. Przy -SkipOrphanLogs to oczekiwane dla car_logs ' +
            '(pominięte wpisy wypisano wyżej); w innym przypadku sprawdź dane przed użyciem bazy.')
    }
    else {
        Write-Host 'Import zakończony, liczby wierszy zgodne.' -ForegroundColor Green
    }
    Write-Host "Po sprawdzeniu aplikacji usuń pliki CSV z $InDir (dane osobowe)."
}
finally {
    Remove-Item $sqlFile -ErrorAction SilentlyContinue
    foreach ($name in $envNames) { [Environment]::SetEnvironmentVariable($name, $savedEnv[$name], 'Process') }
    $password = $null
}
