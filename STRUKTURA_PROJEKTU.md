# Struktura projektu – System Kluczykowy

Repozytorium: https://github.com/DominikPochopien/System-Kluczykowy

Solucja **`SystemKluczykowy.slnx`** składa się z trzech projektów:

| Projekt | Folder | Co to jest |
|---|---|---|
| `SystemKluczykowy.Api` | [`SystemKluczykowy.Api/`](SystemKluczykowy.Api) | backend – ASP.NET Core 10 Web API (C#), EF Core + PostgreSQL (Supabase); w publish serwuje też frontend |
| `SystemKluczykowy.Api.Tests` | [`SystemKluczykowy.Api.Tests/`](SystemKluczykowy.Api.Tests) | testy xUnit na prawdziwym PostgreSQL (Testcontainers) |
| `system-kluczykowy-web` | [`system-kluczykowy-web/`](system-kluczykowy-web) | frontend – Angular 21 (TypeScript, SCSS), projekt `.esproj` dla Visual Studio |

---

## Katalog główny

| Ścieżka | Co tam jest |
|---|---|
| `README.md` | opis projektu, uruchomienie, konfiguracja |
| `CHANGELOG.md` | historia wersji |
| `SystemKluczykowy.slnx` | solucja (Visual Studio / `dotnet build`) |
| `global.json` | `dotnet test` przez Microsoft.Testing.Platform (wymagane przez xUnit v3 na .NET 10) |
| `dotnet-tools.json` | narzędzie `dotnet-ef` w wersji projektu (`dotnet tool restore`) |
| `URUCHOM-DEV.bat` | tryb programowania: okna API (`dotnet run`) i frontendu (`npm start`), przeglądarka na https://localhost:4200 |
| `ZBUDUJ-EXE.bat` | gotowa aplikacja: `publish\SystemKluczykowy.Api.exe` (API + Angular, self-contained) |
| `scripts/POLACZ-SUPABASE.bat` + `polacz-supabase.ps1` | DEV: connection string do Supabase w user-secrets + utworzenie tabel |
| `scripts/UTWORZ-CERTYFIKAT.bat` + `utworz-certyfikat.ps1` | `publish\cert.pfx` – HTTPS dla telefonów w sieci Wi-Fi |
| `scripts/URUCHOM-APLIKACJE.bat` | kopiowany przez `ZBUDUJ-EXE.bat` do `publish\` – start `.exe`, wypisuje adres IP w sieci |
| `.github/workflows/ci.yml` | CI: build, testy backendu i frontendu, `npm audit` |
| `docs/PLAN_NAPRAWY.md`, `docs/PROMPTY_NAPRAWY.md` | plan naprawy etapami i polecenia do poszczególnych etapów |
| `docs/supabase/` | instrukcja Supabase + `01_security.sql` (RLS, zamknięcie Data API) |
| `docs/screenshots/` | zrzuty ekranu do README (`01-…` – `13-…`) |
| `docs/prezentacja-system-kluczykowy.html` | prezentacja projektu (otwierana lokalnie) |
| `publish/` | wynik `ZBUDUJ-EXE.bat` – **nie trafia do Gita** (lokalny `appsettings.Production.json`, `cert.pfx`) |

---

## Backend – `SystemKluczykowy.Api/`

| Ścieżka | Co tam jest |
|---|---|
| `Program.cs` | start aplikacji: sprawdzenie konfiguracji, JWT, rate limiting, ProblemDetails, forwarded headers, `/health`, pliki Angulara |
| `StartupConfigurationCheck.cs` | czytelny komunikat po polsku, gdy brakuje connection stringa, klucza JWT albo certyfikatu |
| `AuthenticationSettings.cs`, `RateLimitPolicies.cs` | ustawienia JWT, nazwa polityki limitu logowania |
| `Controllers/AuthController.cs` | `POST /api/auth/login` – logowanie, token JWT (limit 5 prób/min/IP) |
| `Controllers/CarsController.cs` | `/api/cars` – rejestr, zabranie/zwrot/przejęcie, para kluczy, notatki, zgubione/znalezione, historia |
| `Controllers/AppInfoController.cs` | `GET /api/app/public-url` – adres do kodów QR (`App:PublicBaseUrl` albo IP w sieci lokalnej) |
| `Controllers/ConcurrencyConflictFilter.cs` | `DbUpdateConcurrencyException` (token `xmin`) → 409 Conflict |
| `Services/CarStore.cs` | **logika operacji na kluczach** – walidacja, zmiana stanu i wpisy historii w jednym `SaveChanges()` |
| `Services/UserService.cs` | konta z tabeli `users`, weryfikacja hasła (`PasswordHasher`, PBKDF2) |
| `Services/JwtService.cs` | wystawianie tokenów JWT |
| `Services/DbInitializer.cs` | migracje przy starcie, seed konta admin i (tylko DEV) kont testowych i przykładowych aut |
| `Services/LanAddresses.cs`, `Services/StoreResult.cs` | adresy IP komputera w sieci; wynik operacji (OK / 404 / 409 / 400) |
| `Data/AppDbContext.cs` | model EF Core: `cars`, `car_logs`, `users`, indeksy, klucz obcy |
| `Models/` | `Car` (z tokenem `Version` = `xmin`), `CarLog`, `CarLogActions`, `KeyStatus`, `User`, DTO i rekordy historii |
| `Migrations/` | migracje EF Core – **nie edytować ręcznie**, nowe przez `dotnet ef migrations add` |
| `appsettings*.json` | konfiguracja bez sekretów; wzory: `appsettings.Example.json`, `appsettings.Production.example.json` |
| `SystemKluczykowy.Api.http` | przykładowe zapytania do API (VS / Rider / VS Code REST Client) |
| `Properties/launchSettings.json` | profile `https` (Visual Studio + SpaProxy) i `api` (używany przez `URUCHOM-DEV.bat`) |

**Nowy endpoint / zmiana logiki →** `Controllers/CarsController.cs` + `Services/CarStore.cs` (+ test w `SystemKluczykowy.Api.Tests/CarStoreTests.cs`).

---

## Testy – `SystemKluczykowy.Api.Tests/`

| Ścieżka | Co tam jest |
|---|---|
| `CarStoreTests.cs` | zabranie, zwrot, przejęcie, zgubienie, zwrot zgubionego, dwa równoczesne zabrania, stałość kodów QR |
| `LoginTests.cs` | logowanie: poprawne / złe hasło / konto wyłączone / nieznany użytkownik |
| `Infrastructure/PostgresFixture.cs` | kontener `postgres:17-alpine` (Testcontainers) + migracje |
| `Infrastructure/TestData.cs` | dane testowe i pomocnicze metody |

---

## Frontend – `system-kluczykowy-web/src/app/`

| Ścieżka | Co tam jest |
|---|---|
| `app-routing-module.ts` | trasy: `/login`, `/panel` (pracownik), `/admin`, `/inventory`, `/scanner`, `/key/:code`; lazy loading |
| `admin/admin.component.*` | panel administratora – składa podkomponenty i obsługuje akcje |
| `admin/registry-table/`, `admin/registry-filter/` | tabela rejestru kluczy i filtry (marka, rodzaj klucza) |
| `admin/key-form/` | dodawanie i edycja klucza (także para oryginał + zapas) |
| `admin/qr-panel/` | generowanie etykiet QR (PNG, ZIP dla całej floty) |
| `admin/history-panel/`, `admin/note-panel/`, `admin/confirm-dialog/` | historia klucza, notatki, okno potwierdzenia |
| `admin/styles/` | wspólne style panelu (przyciski, tabela, menu, select) |
| `inventory/` | inwentaryzacja: skanowanie kluczy w szafce i raport rozbieżności |
| `home/` | panel pracownika (Zabierz / Oddaj) |
| `scanner/` | skaner QR pracownika (kamera / wpis ręczny) |
| `key-details/` | ekran klucza po skanie lub po otwarciu adresu z kodu QR |
| `login/` | ekran logowania (zapamiętanie loginu) |
| `services/car.service.ts` | klient HTTP `/api/cars` |
| `services/auth.service.ts`, `services/jwt.ts` | logowanie, sesja, sprawdzanie ważności tokena |
| `services/qr-camera.service.ts` | wspólna obsługa kamery (html5-qrcode) dla skanera i inwentaryzacji |
| `services/app-info.service.ts`, `config/public-url.ts` | adres zapisywany w kodach QR |
| `config/storage-keys.ts` | klucze `localStorage` / `sessionStorage` (`system-kluczykowy.*`) i przeniesienie starych |
| `interceptors/auth.interceptor.ts` | token JWT w nagłówku; 401 → wylogowanie „Sesja wygasła” |
| `guards/auth.guard.ts` | ochrona tras wg roli (admin / pracownik / gość) |
| `theme.ts` | jasny / ciemny motyw |
| `models/` | typy TypeScript (`Car`, `HistoryRecord`, `AppUser`…) |

Pozostałe pliki frontendu: `src/proxy.conf.js` (DEV: `/api` → API na porcie 5296), `src/environments/` (opcjonalny stały `publicBaseUrl`), `angular.json` (budżety rozmiaru, builder testów Vitest), `aspnetcore-https.js` (certyfikat dla `ng serve --ssl`).

---

## Najczęstsze miejsca do edycji

| Chcę zmienić… | Otwórz |
|---|---|
| Wygląd lub zachowanie panelu admina | `system-kluczykowy-web/src/app/admin/` (odpowiedni podkomponent) |
| Logikę zabierania / zwracania / gubienia kluczy | `SystemKluczykowy.Api/Services/CarStore.cs` |
| Ekran skanera pracownika | `system-kluczykowy-web/src/app/scanner/` |
| Uprawnienia | `[Authorize(Roles = …)]` w `SystemKluczykowy.Api/Controllers/`, `guards/auth.guard.ts` |
| Strukturę bazy | `SystemKluczykowy.Api/Models/` + `Data/AppDbContext.cs`, potem `dotnet ef migrations add …` |
| Connection string / sekrety | **nie w plikach repo** – `dotnet user-secrets` (DEV) albo `publish\appsettings.Production.json` (EXE), patrz README |
