# Supabase – wdrożenie bazy krok po kroku (etap 7)

Supabase to tutaj **tylko PostgreSQL**. Backend łączy się bezpośrednio przez Npgsql
(session pooler), Data API Supabase nie jest używane i zamykamy je skryptem `01_security.sql`.
Tło i decyzje: [`docs/PLAN_NAPRAWY.md`, rozdział 6](../PLAN_NAPRAWY.md#6-supabase-krok-po-kroku).

| Plik | Do czego |
|---|---|
| `01_security.sql` | RLS bez polityk + `revoke` dla `anon`/`authenticated` (SQL Editor) |
| `export_local.ps1` | eksport `cars` i `car_logs` z lokalnej bazy `system_kluczykowy` do CSV |
| `import_supabase.ps1` | import CSV do Supabase, mapowanie starych wpisów, `setval`, kontrola liczby wierszy |

> **Nigdy nie wpisuj haseł do plików w repo.** Skrypty pytają o hasło (albo biorą je
> z `PGPASSWORD` ustawionego w bieżącym oknie PowerShella). Pliki CSV zawierają dane
> osobowe – domyślnie trafiają do `%USERPROFILE%\kluczyki-export`, poza repozytorium.

---

## 0. Przygotowanie (raz)

1. Projekty `kluczyki-dev` i `kluczyki-prod`, region **Central EU (Frankfurt)**.
2. Dla każdego: **Connect → Session pooler** → zapisz `Host` i `User` (`postgres.<PROJECT-REF>`).
   Host i użytkownik **różnią się** między dev i prod.
3. `psql` – instaluje się razem z PostgreSQL (`C:\Program Files\PostgreSQL\<wersja>\bin`).
   Skrypty same go znajdą; w razie czego podaj `-PsqlPath`.
4. Narzędzie EF z repo: w katalogu głównym repozytorium `dotnet tool restore`.

### Connection string (format Npgsql)

```
Host=<HOST>;Port=5432;Database=postgres;Username=<postgres.REF>;Password=<HASLO>;SSL Mode=Require;Maximum Pool Size=10
```

- **Port 5432 + host `*.pooler.supabase.com`** = session pooler. Port 5432 ma też połączenie
  bezpośrednie (`db.<ref>.supabase.co`, tylko IPv6) – sprawdzaj host, nie tylko port.
- **Żadnych dodatkowych parametrów nie trzeba.** Session mode przypisuje jedno połączenie
  do bazy na czas całej sesji klienta, więc działają prepared statements i reset połączenia
  przy zwrocie do puli Npgsql (`DISCARD ALL`). Parametry typu `No Reset On Close=true` albo
  wyłączanie prepared statements są potrzebne tylko w trybie transakcyjnym (port 6543),
  którego nie używamy. `Max Auto Prepare` domyślnie i tak wynosi 0.
- `Trust Server Certificate` – od Npgsql 8 niepotrzebne i ignorowane (mamy 10.x).
  `SSL Mode=Require` szyfruje, ale nie weryfikuje certyfikatu serwera. Możesz to zaostrzyć:
  pobierz certyfikat CA z panelu (Database Settings → SSL Configuration), zapisz go poza
  repo i użyj `SSL Mode=VerifyFull;Root Certificate=<ścieżka do .crt>`.
- `Maximum Pool Size=10` – Supabase w session mode wpuszcza najwyżej tyle klientów, ile
  wynosi „Pool Size” w Database Settings (na free domyślnie 15). 10 zostawia zapas na `psql`
  i panel. Nadmiarowi klienci czekają w kolejce do ~1 min, potem dostają błąd.
- Hasło: najlepiej bez `;` i `"` (np. wygenerowane w panelu, alfanumeryczne). Jeśli je ma,
  całą wartość trzeba ująć w cudzysłowy: `Password="ab;c"`.

---

## 1. Dev: schemat

W folderze `AngularApp1.Server`:

```powershell
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Host=<HOST-DEV>;Port=5432;Database=postgres;Username=<postgres.REF-DEV>;Password=<HASLO>;SSL Mode=Require;Maximum Pool Size=10"
dotnet ef database update
```

`database update` tworzy tabele `cars`, `car_logs`, `users`, `__EFMigrationsHistory`
(migracja `InitialCreate`). Start aplikacji też by to zrobił (`Migrate()` w `DbInitializer`).

## 2. Dev: zabezpieczenie Data API

Supabase → **SQL Editor** → wklej `01_security.sql` → **Run**.
Na dole wyniku: wszystkie tabele `rls_wlaczone = true`, drugie zapytanie – 0 wierszy.

## 3. Dev: test aplikacji

1. Ustaw (jeśli jeszcze nie) `Seed:AdminPassword` i ewentualnie `Seed:TestUsersPassword` w user-secrets.
2. Uruchom backend i frontend jak zwykle.
3. Sprawdź: `https://localhost:<port>/health` → `ok`; logowanie adminem; zabranie, oddanie,
   przejęcie, oznaczenie jako zagubiony; historia klucza.
4. W Supabase → Table Editor powinny być nowe wiersze w `cars` / `car_logs`.

## 4. Prod: schemat

Connection stringa prod **nie** zapisuj w user-secrets (tam jest dev). Jednorazowo, w tym
samym oknie PowerShella, w folderze `AngularApp1.Server`:

```powershell
$p = Read-Host "Hasło bazy kluczyki-prod" -AsSecureString
$env:ConnectionStrings__DefaultConnection = "Host=<HOST-PROD>;Port=5432;Database=postgres;Username=<postgres.REF-PROD>;Password=$([System.Net.NetworkCredential]::new('', $p).Password);SSL Mode=Require;Maximum Pool Size=10"
dotnet ef database update
Remove-Item Env:ConnectionStrings__DefaultConnection
```

Zmienna środowiskowa ma pierwszeństwo przed user-secrets, a hasło nie trafia do historii poleceń.
**Nie uruchamiaj jeszcze aplikacji na prod** – najpierw import (krok 6).

## 5. Prod: zabezpieczenie Data API

Jak w kroku 2, ale w projekcie `kluczyki-prod`.

## 6. Prod: import danych z lokalnej bazy

W katalogu głównym repozytorium:

```powershell
# a) eksport z lokalnej bazy system_kluczykowy (pyta o hasło użytkownika postgres)
powershell -ExecutionPolicy Bypass -File docs\supabase\export_local.ps1

# b) import do kluczyki-prod (pyta o potwierdzenie "TAK" i o hasło)
powershell -ExecutionPolicy Bypass -File docs\supabase\import_supabase.ps1 `
    -PoolerHost <HOST-PROD> -User <postgres.REF-PROD>
```

Co robi import:
- przerywa, jeśli `cars`/`car_logs` w Supabase nie są puste (ochrona przed podwójnym importem),
- wszystko w jednej transakcji – błąd = nic nie zostaje zapisane,
- stare wpisy `RETURN` z notatką „Automatyczny zwrot przy przejęciu przez X” zamienia na
  `FORCE_RETURN` z notatką `X` (tak zapisuje je obecny kod),
- normalizuje statusy (`FREE`/`IN_USE`/`LOST`), pusty model → `-`,
- przerywa, jeśli są wpisy historii dla nieistniejących kluczy (stara baza nie miała klucza
  obcego) – wypisuje ich `carid`; świadomie pominiesz je flagą `-SkipOrphanLogs`,
- ustawia liczniki `cars."Id"` i `car_logs.id` (`setval`),
- na końcu pokazuje tabelę: liczba wierszy w lokalnej bazie / w CSV / w Supabase.

Konta: tabela `users` nie jest przenoszona (wcześniej konta były w kodzie). Admin powstaje
z `Seed__AdminPassword` przy pierwszym starcie. Stare wpisy historii mają loginy
pracowników – pokażą się poprawnie z nazwą, gdy powstaną konta o tych samych loginach.

Alternatywa: jeśli dane lokalne były tylko testowe, pomiń ten krok i zacznij od pustej bazy.

## 7. Prod: pierwszy start

Aplikacja w trybie Production (`.exe` z etapu 7b albo hosting z etapu 8) z ustawionymi:
`ConnectionStrings__DefaultConnection` (prod), `Authentication__JwtKey` (**inny** niż dev),
`Seed__AdminPassword` (tylko na pierwszy start, potem usuń). Sprawdź `/health` i logowanie.

## 8. Security Advisor

W obu projektach: **Advisors → Security Advisor** → *Refresh*. Nie powinno być błędów
„RLS Disabled in Public” ani „Policy Exists RLS Disabled”. Informacja „RLS Enabled No Policy”
jest **oczekiwana** – to właśnie nasz stan „nikt przez Data API”.

## Później

- Każda nowa tabela z migracji → dopisz ją do `01_security.sql` i uruchom go ponownie na dev i prod.
- Free plan nie ma backupów: cotygodniowy `pg_dump` bazy prod (rozdział 6.6 planu).
- Usuń pliki CSV z `%USERPROFILE%\kluczyki-export` po udanym imporcie.
