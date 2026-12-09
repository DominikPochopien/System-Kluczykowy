# Supabase – wdrożenie bazy krok po kroku (etap 7)

Supabase to tutaj **tylko PostgreSQL**. Backend łączy się bezpośrednio przez Npgsql
(session pooler), Data API Supabase nie jest używane i zamykamy je skryptem `01_security.sql`.
Tło i decyzje: [`docs/PLAN_NAPRAWY.md`, rozdział 6](../PLAN_NAPRAWY.md#6-supabase-krok-po-kroku).

| Plik | Do czego |
|---|---|
| `01_security.sql` | RLS bez polityk + `revoke` dla `anon`/`authenticated` (SQL Editor) |
| [`scripts/POLACZ-SUPABASE.bat`](../../scripts/POLACZ-SUPABASE.bat) | tryb DEV: pyta o host, użytkownika i hasło, zapisuje connection string w user-secrets i tworzy tabele (`dotnet ef database update`) |

Baza powstaje **od zera** w Supabase – schemat tworzy migracja EF, konto admina seed przy
pierwszym starcie. Lokalny PostgreSQL nie jest potrzebny.

> **Nigdy nie wpisuj haseł ani hosta/identyfikatora projektu do plików w repo.** Skrypt pyta
> o nie przy uruchomieniu i zapisuje je tylko w user-secrets (profil użytkownika Windows).

---

## 0. Przygotowanie (raz)

1. Projekty `kluczyki-dev` i `kluczyki-prod`, region **Central EU (Frankfurt)**.
2. Dla każdego: **Connect → Session pooler** → zapisz `Host` i `User` (`postgres.<PROJECT-REF>`).
   Host i użytkownik **różnią się** między dev i prod.
3. Narzędzie EF z repo: w katalogu głównym repozytorium `dotnet tool restore`
   (`POLACZ-SUPABASE.bat` robi to sam).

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

Najprościej: dwuklik **`scripts\POLACZ-SUPABASE.bat`** – pyta o host poolera, użytkownika
(`postgres.<PROJECT-REF>`) i hasło, zapisuje connection string w user-secrets i tworzy tabele.
Przy kolejnym uruchomieniu Enter zostawia obecny host i użytkownika (odczytane z user-secrets,
nie są wypisywane na ekranie) – wystarczy podać hasło.

Ręcznie, w folderze `SystemKluczykowy.Api`:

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
samym oknie PowerShella, w folderze `SystemKluczykowy.Api`:

```powershell
$p = Read-Host "Hasło bazy kluczyki-prod" -AsSecureString
$env:ConnectionStrings__DefaultConnection = "Host=<HOST-PROD>;Port=5432;Database=postgres;Username=<postgres.REF-PROD>;Password=$([System.Net.NetworkCredential]::new('', $p).Password);SSL Mode=Require;Maximum Pool Size=10"
dotnet ef database update
Remove-Item Env:ConnectionStrings__DefaultConnection
```

Zmienna środowiskowa ma pierwszeństwo przed user-secrets, a hasło nie trafia do historii poleceń.
(Ten krok jest opcjonalny – tabele utworzy też sama aplikacja przy pierwszym starcie.)

## 5. Prod: zabezpieczenie Data API

Jak w kroku 2, ale w projekcie `kluczyki-prod`.

## 6. Prod: dane startowe

Baza prod startuje pusta: przy pierwszym starcie aplikacja tworzy tabele (migracja)
i konto `admin` z `Seed:AdminPassword`; klucze dodaje admin w panelu (przykładowe auta
i konta testowe powstają tylko w środowisku Development). Danych z dawnej lokalnej bazy
nie przenosimy (skrypty eksportu/importu CSV zostały usunięte – są w historii Gita,
commit `29ff80c`, gdyby kiedyś były potrzebne).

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
