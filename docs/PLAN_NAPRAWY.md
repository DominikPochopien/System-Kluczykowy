# Plan naprawy i rozwoju – System Kluczykowy

> Dokument wyjaśnia **co**, **dlaczego** i **w jakiej kolejności** naprawiamy w projekcie, jak przenieść bazę na Supabase (bez lokalnego PostgreSQL) i jak uruchamiać aplikację jednym kliknięciem (`.bat` / `.exe`). Docker i hosting w internecie to osobny, późniejszy **krok nauki** (etap 8).
> Gotowe polecenia dla AI (Claude Code) do każdego etapu są w pliku [`PROMPTY_NAPRAWY.md`](PROMPTY_NAPRAWY.md).
> Numery w nawiasach, np. **(P1)**, odsyłają do listy problemów z przeglądu kodu.

## Status (2026-12-09) – wersja 1.0.0

| Etap | Stan |
|---|---|
| 0 – porządek w repo | ✅ zrobione |
| 1 – sekrety i bezpieczeństwo API | ✅ zrobione |
| 2 – stabilne kody QR | ✅ zrobione |
| 3 – logika operacji na kluczach | ✅ zrobione |
| 4 – użytkownicy w bazie + czyste migracje | ✅ zrobione |
| 5 – frontend | ✅ zrobione |
| 6 – testy i CI | ✅ zrobione |
| 7 – Supabase | ✅ zrobione – baza założona **od zera** (bez przenoszenia danych z lokalnej bazy) |
| 7b – `.bat` / `.exe` | ✅ zrobione |
| 8 – Docker + hosting | ⏳ do zrobienia (krok nauki) |
| 9 – dokumentacja | ✅ zrobione (README, `STRUKTURA_PROJEKTU.md`, `CHANGELOG.md`, porządek w repo) |
| 9b – zmiana nazw | ✅ zrobione: `SystemKluczykowy.Api`, `SystemKluczykowy.Api.Tests`, `system-kluczykowy-web`, `SystemKluczykowy.slnx` |
| 10 – ulepszenia | ⏳ opcjonalnie (panel kont, SignalR, model Vehicle/Key) |

Historia zmian: [`CHANGELOG.md`](../CHANGELOG.md). Ścieżki w tym dokumencie odpowiadają już nowym nazwom projektów; opisy etapów zostały w formie planu (stan „przed”).

---

## Spis treści

1. [Stan wyjściowy w 2 minuty](#1-stan-wyjściowy-w-2-minuty)
2. [Podjęte decyzje](#2-podjęte-decyzje)
3. [Docelowa architektura – co to znaczy „działa bez odpalania”](#3-docelowa-architektura)
4. [Kolejność etapów i dlaczego taka](#4-kolejność-etapów)
5. [Etapy szczegółowo](#5-etapy-szczegółowo)
6. [Supabase krok po kroku](#6-supabase-krok-po-kroku)
7. [Hosting backendu krok po kroku](#7-hosting-backendu-krok-po-kroku)
8. [O czym łatwo zapomnieć](#8-o-czym-łatwo-zapomnieć)
9. [Koszty i limity](#9-koszty-i-limity)
10. [Słowniczek](#10-słowniczek)
11. [Checklista przed oddaniem do użytku](#11-checklista-przed-oddaniem-do-użytku)

---

## 1. Stan wyjściowy w 2 minuty

Aplikacja działa i wygląda dobrze, ale ma trzy problemy, które **blokują użycie w firmie**:

| # | Problem | Co się stanie, jeśli zostawimy |
|---|---|---|
| P1 | Klucz JWT jest w repozytorium (także w `appsettings.Production.json`) | Każdy, kto zna repo, może sam wystawić sobie token administratora. |
| P2 | `DbInitializer` przy każdym starcie przepisuje kody QR i numery kluczy | Po restarcie serwera wydrukowane naklejki QR mogą przestać działać i nikt o tym nie wie. |
| P3 | Produkcyjny build Angulara kończy się błędem (przekroczone budżety) | Nie da się wdrożyć aktualnej wersji; w repo leży stary build `publish-test/`. |

Do tego kilka błędów logiki (dwie osoby mogą „zabrać” ten sam klucz jednocześnie, historia zostaje otwarta po oznaczeniu klucza jako zagubiony), bałagan w migracjach EF, użytkownicy wpisani na sztywno w kod oraz martwy kod (`backend/`, `src/`, szablon WeatherForecast).

---

## 2. Podjęte decyzje

| Temat | Decyzja | Skutek w kodzie |
|---|---|---|
| **Punkt 15 – zwrot zagubionego klucza** | Pracownik **może** oddać klucz oznaczony jako zagubiony. | Zwrot zagubionego klucza zostaje dozwolony, ale musi zostawić ślad w historii: wpis **FOUND** („odnaleziony przy zwrocie przez X”) i **RETURN**. Dziś zwrot po cichu kasuje informację o zgubieniu. |
| Zwrot cudzego klucza | *Założenie:* zostaje dozwolony, tak jak teraz (np. ktoś odnosi klucz za kolegę). | Historia zapisuje, kto faktycznie oddał. Jeśli chcesz to zablokować – jedna linijka w `CarStore.Return`. |
| Baza danych | **Supabase** (zarządzany PostgreSQL w chmurze, region UE). | Zmienia się tylko connection string + konfiguracja; EF Core i Npgsql zostają. |
| Backend | Zostaje **ASP.NET Core**. | Patrz rozdział 3. |
| **Uruchamianie (teraz)** | Jedno kliknięcie: `URUCHOM-DEV.bat` do programowania, `SystemKluczykowy.Api.exe` (z `dotnet publish`) do pokazywania i używania. | Etap 7b. Działa, gdy Twój komputer jest włączony. |
| **Docker + hosting (później)** | Krok nauki po ustabilizowaniu aplikacji – Dockerfile, Render, link do wersji online w README (portfolio). | Etap 8, opcjonalny na teraz. |
| Kody QR | Kod QR nadawany **raz** przy tworzeniu klucza i **nigdy nie zmieniany automatycznie**. | Zmiana tablic nie zmienia kodu QR. Naklejki zostają ważne. |
| Konta | Użytkownicy w tabeli `users`, hasła hashowane (PBKDF2). | Koniec haseł w kodzie i README. |

---

## 3. Docelowa architektura

### Najważniejsze: Supabase to tylko baza

Przeniesienie bazy do Supabase sprawi, że **nie musisz mieć PostgreSQL na swoim komputerze**. Ale aplikacja to trzy części:

```
 Telefon / PC pracownika
        │  HTTPS (wymagane przez kamerę!)
        ▼
 ┌──────────────────────────────────┐
 │  Backend ASP.NET Core (Docker)   │  ← musi gdzieś stale działać
 │  + frontend Angular w wwwroot    │     (Render / Azure / serwer firmy)
 └──────────────────────────────────┘
        │  Npgsql, SSL, pooler (port 5432)
        ▼
 ┌──────────────────────────────────┐
 │  Supabase PostgreSQL (UE)        │  ← tylko dane: cars, car_logs, users
 └──────────────────────────────────┘
```

Żeby „działało bez odpalania”, **backend też musi być w chmurze**. Frontend jest serwowany przez backend (tak jak dziś po `dotnet publish`), więc wystarczy jedna usługa.

**Plan na teraz (bez Dockera):** baza w Supabase, backend + frontend jako jeden plik `.exe` uruchamiany na Twoim komputerze (etap 7b):

```
 Przeglądarka / telefon w tej samej sieci Wi-Fi
        │  https://localhost:5001  albo  https://<IP-komputera>:5001
        ▼
 ┌──────────────────────────────────┐
 │  SystemKluczykowy.Api.exe          │  ← Twój komputer, uruchamiany dwuklikiem
 │  (API + Angular w wwwroot)       │
 └──────────────────────────────────┘
        │  internet, SSL
        ▼
 Supabase PostgreSQL (UE)
```

**Plan na później (krok nauki):** ten sam `.exe` spakowany w obraz Dockera i uruchomiony na Renderze – działa 24/7, bez Twojego komputera (etap 8).

### Dwie drogi – i dlaczego wybieramy A

| | **A. Supabase (baza) + ASP.NET w chmurze** ✅ | B. „Pełny Supabase” (Auth + RLS + Edge Functions), bez ASP.NET |
|---|---|---|
| Ile kodu trzeba przepisać | Mało – zmiana konfiguracji + Dockerfile | Cały backend od nowa (TypeScript/SQL) |
| Gdzie jest logika | C#, jak teraz | Polityki RLS w SQL + funkcje |
| Ryzyko | Niskie | Wysokie |
| Wartość na praktykach | Pokazujesz pełny stack .NET + wdrożenie | Inna technologia |

**Rekomendacja: A.** Droga B ma sens dopiero przy przepisywaniu projektu od zera.

### Środowiska

| Środowisko | Baza | Backend | Kto uruchamia |
|---|---|---|---|
| **dev** (Twój komputer) | Supabase – projekt `kluczyki-dev` | `URUCHOM-DEV.bat` (`dotnet run` + `npm start`) | Ty, tylko gdy programujesz |
| **prod – teraz** | Supabase – projekt `kluczyki-prod` | `SystemKluczykowy.Api.exe` na Twoim komputerze | Ty, dwuklikiem |
| **prod – później** | Supabase – projekt `kluczyki-prod` | Docker na Renderze / serwer firmy, 24/7 | Nikt – działa sam |

Free plan Supabase pozwala na 2 aktywne projekty, więc dev i prod mieszczą się za darmo. Lokalny PostgreSQL i pgAdmin przestają być potrzebne.

---

## 4. Kolejność etapów

| Etap | Cel | Punkty z przeglądu | Ryzyko zmian | Czas (orient.) |
|---|---|---|---|---|
| **0** | Porządek w repo, gałąź robocza, kopia bazy | P11, 30, 34 (część) | brak | 1–2 h |
| **1** | Sekrety i bezpieczeństwo API | P1, 12, 13, 14, 28, 30 | niskie | 2–3 h |
| **2** | Stabilne kody QR (koniec nadpisywania) | P2, P10, 27 | średnie | 2 h |
| **3** | Poprawna logika operacji na kluczach | P4, P5, P6, 15, 16, 17, 18, 19, 25, 32 | średnie | 1 dzień |
| **4** | Użytkownicy w bazie + czyste migracje EF | P7, P9 | średnie | 1 dzień |
| **5** | Frontend: build, sesja, błędy, UX, paczki | P3, 20, 21, 22, 24, 26, 31, 35 | średnie | 1–2 dni |
| **6** | Testy i CI (GitHub Actions) | P23 | brak | 1 dzień |
| **7** | Supabase (dev + prod) i przeniesienie danych | – | średnie | 2–3 h |
| **7b** | Uruchamianie jednym kliknięciem: `.bat` (dev) i `.exe` (publish) + HTTPS w sieci lokalnej | P8 | niskie | 2–4 h |
| 8 *(nauka, później)* | Docker + hosting w chmurze (Render), link do wersji online | – | średnie | 0,5–1 dzień |
| **9** | Dokumentacja i nazewnictwo | P33, P34 | niskie | 2–4 h |
| 10 *(opcja)* | Ulepszenia: panel kont, SignalR, model Vehicle/Key | – | – | – |

**Dlaczego tak?**
- **Etap 2 przed wszystkim innym, co dotyka danych** – dopóki `DbInitializer` przepisuje kody, każdy restart może zepsuć naklejki.
- **Etap 4 przed etapem 7** – do Supabase wchodzimy z czystymi migracjami. Obecny stan migracji wywróci się na nowej bazie.
- **Etap 5 przed etapem 7b** – plik `.exe` z `dotnet publish` zawiera produkcyjny build Angulara, który dziś pada na budżetach.
- **Etap 8 (Docker) na końcu, jako nauka** – najpierw aplikacja ma działać i być przetestowana; Docker tylko ją „pakuje”. Uczysz się jednej nowej rzeczy naraz.
- **Etykiety QR drukujemy po ustaleniu docelowego adresu** – kod zawiera adres strony (patrz 7b i 7.6).

Każdy etap = osobny commit (albo kilka) na gałęzi `naprawa`, po każdym: build + szybki test ręczny.

---

## 5. Etapy szczegółowo

### Etap 0 – Przygotowanie i porządek w repo

**Po co:** zacząć od czystego, bezpiecznego stanu i mieć możliwość cofnięcia.

**Co robimy:**
1. Kopia bazy lokalnej (zanim cokolwiek ruszymy):
   ```bash
   pg_dump -h localhost -U postgres -d system_kluczykowy -F c -f backup_przed_naprawa.dump
   ```
2. Gałąź robocza: `git checkout -b naprawa`.
3. Ustawienie autora commitów: `git config user.name "Dominik Pochopień"` (dziś commity są jako „user”).
4. Usunięcie z repo (z `git rm`):
   - `SystemKluczykowy.Api/publish-test/` (84 pliki, stary build z sekretami),
   - `backend/` i `src/` (puste pliki i szablon .NET 8),
   - `Properties/PublishProfiles/FolderProfile.pubxml.bak`, `docs/screenshots/desktop.ini`,
   - pusty `package-lock.json` w katalogu głównym.
5. `.gitattributes` (koniec problemu CRLF/LF):
   ```
   * text=auto
   *.bat text eol=crlf
   *.png binary
   *.ico binary
   ```
6. Uzupełnienie `.gitignore`: `publish*/`, `*.bak`, `desktop.ini`, `appsettings.*.local.json`.

**Jak sprawdzić:** `git status` czysty, aplikacja uruchamia się jak wcześniej.

> **Czy trzeba czyścić historię Gita z sekretów?** Nie, jeśli w etapie 1 **zmienimy** klucz JWT i hasło do bazy. Stare wartości w historii staną się bezużyteczne.

---

### Etap 1 – Sekrety i bezpieczeństwo API

**Po co:** zamknąć możliwość podrobienia tokena i podstawowe furtki.

**Co zmieniamy:**

| Zmiana | Plik | Jak |
|---|---|---|
| Klucz JWT i hasło do bazy poza repo | `appsettings*.json` | puste wartości w plikach; dev: `dotnet user-secrets`; prod: zmienne środowiskowe |
| Nowy, losowy klucz JWT | – | min. 64 znaki, np. `openssl rand -base64 48` |
| Usunięcie CORS | `Program.cs:79-86`, `121` | frontend i API są pod tym samym adresem (w dev przez proxy Angulara), więc CORS jest zbędny |
| Forwarded headers na początku potoku | `Program.cs:88-93`, `123` | `app.UseForwardedHeaders()` jako pierwszy middleware |
| Limit prób logowania | `Program.cs`, `AuthController.cs` | `AddRateLimiter` – np. 5 prób/min na IP |
| Krótszy token | `appsettings.json` | `JwtExpireMinutes: 720` (12 h) zamiast 7 dni |
| Użytkownik zawsze z tokena | `CarsController.cs:131-145` | usunąć `LoginId`/`MarkedBy` z body – koniec podpisywania się cudzym nazwiskiem |
| Usunięcie szablonu pogodowego | `WeatherForecastController.cs`, `WeatherForecast.cs`, `.http`, `proxy.conf.js` | endpoint był dostępny bez logowania |
| HSTS w produkcji | `Program.cs` | `if (!app.Environment.IsDevelopment()) app.UseHsts();` |

**Sekrety – jak to działa:**
```bash
# raz, w folderze SystemKluczykowy.Api
dotnet user-secrets init
dotnet user-secrets set "Authentication:JwtKey" "<losowe 64 znaki>"
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Host=...;Password=..."
```
W produkcji te same klucze ustawia się jako zmienne środowiskowe z podwójnym podkreślnikiem:
`Authentication__JwtKey`, `ConnectionStrings__DefaultConnection`.

**Limit logowania – przykład:**
```csharp
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;

builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.AddPolicy("login", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 5, Window = TimeSpan.FromMinutes(1) }));
});
// ...
app.UseRateLimiter();

// AuthController.Login:
[EnableRateLimiting("login")]
```

**Forwarded headers – uwaga dla hostingu:** na platformach typu Render aplikacja jest osiągalna wyłącznie przez proxy platformy, a jego adresów IP nie znamy. Tam czyszczenie `KnownIPNetworks`/`KnownProxies` jest akceptowalne, **ale** ustaw `ForwardLimit = 1` i wywołuj `UseForwardedHeaders()` jako pierwszy. Na własnym serwerze firmy wpisz konkretny adres IP reverse proxy.

---

### Etap 2 – Stabilne kody QR

**Po co:** naklejka QR raz wydrukowana ma działać zawsze.

**Co zmieniamy:**
1. `DbInitializer.Initialize` zostawia tylko `db.Database.Migrate()` i seed przykładowych aut. Usuwamy wywołania i metody: `AllowSpareKeysForSamePlate`, `EnsureNoteColumn`, `EnsureLogNoteColumn`, `RenameLegacyKeyNames`, `MigrateLegacyQrCodes`, `SyncQrRegistrationSuffix` oraz ich helpery.
   - Te przekształcenia **już się wykonały** na Twojej bazie, więc ich usunięcie niczego nie psuje.
   - Kolumny `Note` dodane surowym SQL trafią do porządnej migracji w etapie 4.
2. Edycja tablic **nie zmienia kodu QR**:
   - frontend (`admin.component.ts` ~1065): w payloadzie edycji wysyłamy `qrCode` bez zmian (`selected.qrCode`),
   - backend (`CarStore.Update`): kod QR zmieniany tylko, jeśli przyszedł jawnie inny **i** nie koliduje.
3. Walidacja formatu przy tworzeniu (`CarStore.Create`): `KeyNumber` musi pasować do `^K-[OZ]-\d{2,}$`, `QrCode` do `^[A-Z0-9-]{3,50}$` – żeby nie wpadały „dziwne” rekordy przez API.

**Jak sprawdzić:** utwórz klucz, zmień tablice, zrestartuj backend → kod QR identyczny jak przed zmianą, stara naklejka działa.

> Format kodu (slot + 2 znaki z tablic) zostaje dla nowych kluczy – po prostu przestaje być przeliczany. Ewentualna zmiana na losowy identyfikator to etap 10.

---

### Etap 3 – Poprawna logika operacji na kluczach

**Po co:** historia i stan klucza muszą być zawsze spójne, także gdy dwie osoby działają jednocześnie.

**3.1 Współbieżność (P4) – token wersji `xmin`**

PostgreSQL ma ukrytą kolumnę `xmin`, która zmienia się przy każdej modyfikacji wiersza. EF Core (Npgsql) może jej użyć jako tokenu współbieżności:

```csharp
// Models/Car.cs
[Timestamp]
public uint Version { get; set; }   // Npgsql mapuje to na systemową kolumnę xmin
```

Gdy dwie osoby jednocześnie zabierają ten sam klucz, druga dostanie `DbUpdateConcurrencyException` → zwracamy **409 Conflict** „Ktoś właśnie zabrał ten klucz – odśwież”.

**3.2 Atomowość (P5) – jeden `SaveChanges` na operację**

Dziś: zmiana statusu → `SaveChanges()` → dodanie logu → drugi `SaveChanges()`. Jeśli drugi padnie, stan i historia się rozjeżdżają. Poprawnie:

```csharp
// najpierw walidacja (np. długość notatki), potem zmiany
car.Status = "IN_USE";
car.HeldBy = loginId;
_db.CarLogs.Add(new CarLog { CarId = car.Id, Action = "TAKE", Username = loginId, Timestamp = now, Note = note });
_db.SaveChanges();   // jedna transakcja: albo wszystko, albo nic
```

**3.3 Pozostałe poprawki logiki**

| # | Zmiana | Plik |
|---|---|---|
| P5 | Walidacja notatki **przed** `CloseOpenTakeSession` | `CarStore.Take` |
| P6 | `MarkLost` na kluczu „w użyciu” zamyka sesję wpisem RETURN (notatka „oznaczony jako zagubiony”) | `CarStore.MarkLost` |
| P6 | `GetHistory` pokazuje zdarzenia LOST i FOUND | `CarStore.GetHistory` + widok historii |
| **15** | Zwrot zagubionego klucza przez pracownika: dozwolony, dopisuje **FOUND** + **RETURN**, czyści `LostAt/LostBy` | `CarStore.Return` |
| 15 | `MarkFound` zapisuje login admina zamiast `"system"` | `CarStore.MarkFound` |
| 16 | `UpdateNote` zmienia log tylko gdy klucz jest „w użyciu” | `CarStore.UpdateNote` |
| 17 | `Update` sprawdza rodzaj klucza według **nowego** `keyNumber` | `CarStore.Update:302` |
| 18 | DTO z `[Required]`, `[MaxLength]` → 400 zamiast 500; `AddProblemDetails()` + `UseExceptionHandler()` | `Models/*`, `Program.cs` |
| 19 | Usunięcie martwych `catch (PostgresException)` | `CarStore.cs` |
| 25 | Akcja `FORCE_RETURN` w logu zamiast rozpoznawania po treści notatki; statusy jako `enum` z konwersją na string; 409 bez dopasowywania tekstu | `CarStore`, `CarsController`, `admin.component.ts` |
| 32 | `Delete` → 404 gdy brak; klucz z historią – usuwanie miękkie (`IsDeleted`) zamiast kasowania | `CarStore.Delete` |
| 29 | Pracownik nie widzi cudzej notatki (`Note`) | `CarsController.MaskHolderForEmployee` → DTO |

**Zwrot zagubionego klucza – szkic:**
```csharp
var wasLost = car.Status == "LOST";
if (car.Status == "FREE") return (null, "To auto jest już oddane.");

car.Status = "FREE"; car.HeldBy = null; car.TakenAt = null;
car.LostAt = null;  car.LostBy = null;
car.ReturnedBy = loginId; car.ReturnedAt = now;

if (wasLost)
    _db.CarLogs.Add(new CarLog { CarId = car.Id, Action = "FOUND", Username = loginId,
                                 Timestamp = now, Note = $"Odnaleziony przy zwrocie przez {loginId}" });
_db.CarLogs.Add(new CarLog { CarId = car.Id, Action = "RETURN", Username = loginId, Timestamp = now, Note = returnNote });
_db.SaveChanges();
```

**Jak sprawdzić:** scenariusze ręczne – zabierz/oddaj, przejęcie z notatką > 2000 znaków (ma się nie zapisać nic), zgub klucz w użyciu → historia zamknięta, pracownik oddaje zgubiony → w historii FOUND + RETURN.

---

### Etap 4 – Użytkownicy w bazie + czyste migracje

**Po co:** (a) konta zarządzane bez rekompilacji, bezpieczne hasła; (b) migracje, które zadziałają na nowej bazie w Supabase.

**4.1 Reset migracji – dlaczego to bezpieczne właśnie teraz**

Przenosimy się na **nową, pustą bazę** w Supabase, więc zamiast naprawiać zepsuty snapshot:
1. Usuwamy cały folder `Migrations/` i `ConfigureWarnings(...PendingModelChangesWarning)` z `Program.cs`.
2. Porządkujemy model w `AppDbContext` (nazwy kolumn bez zmian, żeby łatwo przenieść dane; dochodzi `Version`/xmin, FK `car_logs.carid → cars.Id`, indeks `car_logs(carid, timestamp)`, tabela `users`).
3. Tworzymy jedną migrację: `dotnet ef migrations add InitialCreate`.
4. Od tej chwili **każda** zmiana schematu wyłącznie przez `dotnet ef migrations add`.

Lokalna baza z pgAdmin zostaje jako źródło danych do przeniesienia (rozdział 6) – nie migrujemy jej.

**4.2 Tabela `users`**

| Kolumna | Typ | Uwagi |
|---|---|---|
| `Id` | int, identity | |
| `Username` | varchar(50), unikalny, małe litery | |
| `DisplayName` | varchar(100) | |
| `PasswordHash` | text | `PasswordHasher<User>` (PBKDF2, sól wbudowana) |
| `Role` | varchar(20) | `Admin` / `Pracownik` |
| `IsActive` | bool | wyłączenie konta bez usuwania historii |
| `CreatedAt` | timestamptz | |

`UserStore` (singleton z listą) → `UserService` (scoped, czyta z bazy). `PasswordHasher<TUser>` jest we współdzielonym frameworku ASP.NET Core – nie trzeba dodawać paczki.

**Seed konta admina** – tylko gdy tabela pusta, hasło ze zmiennej środowiskowej `Seed__AdminPassword` (brak zmiennej = brak seeda, nie domyślne `admin123`). Konta testowe (`pracownik`, `dominik`…) tylko w środowisku Development.

**Jak sprawdzić:** pusta baza → start → logowanie adminem z hasłem ze zmiennej; zły login 5× → 429.

---

### Etap 5 – Frontend

**5.1 Build produkcyjny (P3)**
- Lazy loading tras `/admin` i `/inventory` (`loadComponent`/`loadChildren`) – zmniejsza bundle startowy poniżej 1 MB.
- Podział `admin.component` (1724 linie TS, 40 kB SCSS) na komponenty: tabela rejestru, formularz klucza, panel QR, historia, notatki, okno potwierdzenia.
- Fonty Manrope lokalnie (`@fontsource/manrope`) zamiast Google Fonts – build działa offline i brak problemu z RODO.
- **Kryterium:** `npm run build` (konfiguracja production) przechodzi bez błędów.

**5.2 Sesja i błędy**
- Interceptor: odpowiedź 401 → wylogowanie i przejście do `/login?returnUrl=…` z komunikatem „Sesja wygasła”.
- `AuthService.isAuthenticated()` sprawdza `exp` z tokena.
- `guestGuard` używa parametru `route` zamiast `inject(ActivatedRoute)`.
- Komunikaty dla użytkownika bez instrukcji dla programisty (`dotnet publish`, `dotnet run`).

**5.3 Logika**
- Dodanie pary kluczy O+Z → jeden endpoint backendu `POST /api/cars/pair` (transakcja) zamiast `forkJoin`.
- Adres w kodzie QR z konfiguracji (`environment.publicBaseUrl`), nie z `window.location.origin`.
- Usunięcie podwójnego `updateNote` po `takeCar` (`admin.component.ts:1383`).
- Wspólny `QrCameraService` dla `scanner` i `inventory` (dziś ~300 zduplikowanych linii).

**5.4 Paczki i UX**
- `ng update @angular/core @angular/cli` (≥ 21.2.28), potem `npm audit fix`.
- Usunięcie `jest-editor-support`; `run-script-os` do `devDependencies` z wersją.
- `index.html`: usunąć `maximum-scale=1, user-scalable=no`.
- Literówki: „zebrania” → „zabrania”, „pobrać auta” → „zabrać klucz”.

---

### Etap 6 – Testy i CI

- **Backend:** projekt `SystemKluczykowy.Tests` (xUnit). Testy `CarStore` na prawdziwym PostgreSQL (Testcontainers) albo na osobnej bazie testowej. Scenariusze minimum: zabranie, zwrot, przejęcie, zgubienie w użyciu, zwrot zgubionego przez pracownika, dwa równoczesne zabrania (jedno musi dostać 409).
- **Frontend:** naprawa `app.spec.ts` (dziś się nie kompiluje), testy guardów, interceptora i generowania kodów.
- **CI:** `.github/workflows/ci.yml` – `dotnet build`, `dotnet test`, `npm ci`, `npm run build`, `npm test`, `npm audit --audit-level=high`.

---

### Etap 7 – Supabase → patrz [rozdział 6](#6-supabase-krok-po-kroku)

### Etap 7b – Uruchamianie jednym kliknięciem (`.bat` i `.exe`)

**Po co:** żeby nie odpalać dwóch okien i nie pamiętać poleceń. Dwa tryby:

| Tryb | Plik | Kiedy | Co robi |
|---|---|---|---|
| **Programowanie** | `URUCHOM-DEV.bat` | gdy zmieniasz kod | otwiera dwa okna: `dotnet run` (API) i `npm start` (Angular z automatycznym odświeżaniem); otwiera przeglądarkę |
| **Gotowa aplikacja** | `ZBUDUJ-EXE.bat` → `publish\SystemKluczykowy.Api.exe` | pokaz, codzienne używanie | jeden proces, jeden adres, frontend w środku; na komputerze nie musi być .NET ani Node |

**`URUCHOM-DEV.bat` – szkic** (zastępuje `1-URUCHOM-API.bat` i `2-URUCHOM-FRONT.bat`):
```bat
@echo off
start "API" cmd /k "cd /d %~dp0SystemKluczykowy.Api && dotnet run --launch-profile api"
start "Frontend" cmd /k "cd /d %~dp0system-kluczykowy-web && npm start"
timeout /t 20 >nul
start https://localhost:4200
```

**`ZBUDUJ-EXE.bat` – szkic:**
```bat
@echo off
cd /d "%~dp0"
dotnet publish SystemKluczykowy.Api -c Release -r win-x64 --self-contained -o publish
```
- `--self-contained` = w folderze jest całe środowisko .NET, więc `.exe` działa na komputerze bez zainstalowanego .NET.
- Trzeba sprawdzić, czy `dotnet publish` sam buduje Angulara przez `system-kluczykowy-web.esproj`. Jeśli nie – skrypt robi `npm ci` + `npm run build` i kopiuje `dist/.../browser` do `publish\wwwroot`.

**Konfiguracja `.exe` – ważne:**
- `.exe` uruchamia się w trybie **Production**, a **user-secrets działają tylko w Development**. Dlatego obok `.exe` leży lokalny plik `publish\appsettings.Production.json` z connection stringiem do `kluczyki-prod` i kluczem JWT.
- Ten plik **nie może trafić do Gita** – w repo jest tylko wzór `appsettings.Production.example.json`, a `publish*/` jest w `.gitignore` (etap 0).
- Brak konfiguracji → aplikacja kończy się czytelnym komunikatem, co uzupełnić.

**HTTPS i telefon w tej samej sieci Wi-Fi:**
- Na tym samym komputerze kamera działa pod `https://localhost:5001`.
- Z telefonu potrzebny jest HTTPS z certyfikatem. Eksportujemy certyfikat deweloperski:
  ```bash
  dotnet dev-certs https -ep publish\cert.pfx -p <HASLO_CERTYFIKATU>
  ```
  i wskazujemy go w `appsettings.Production.json` (sekcja `Kestrel:Endpoints`, nasłuch na `0.0.0.0:5001`). Telefon pokaże ostrzeżenie o niezaufanym certyfikacie – akceptujesz je raz, jak dziś przy `npm start`.
- Zapora Windows: przy pierwszym uruchomieniu zezwól na dostęp w **sieci prywatnej**.
- Adres IP komputera może się zmieniać (DHCP) – skrypt startowy wypisuje aktualny adres do wpisania na telefonie. Docelowo warto poprosić o stały adres w sieci firmy.

**`URUCHOM-APLIKACJE.bat`** w folderze `publish`: uruchamia `.exe`, wypisuje adresy (`localhost` i IP w sieci) i otwiera przeglądarkę.

**Etykiety QR w tym trybie:** `publicBaseUrl` ustaw na adres, pod którym telefony będą wchodzić (np. `https://192.168.1.50:5001`). Skaner w aplikacji działa niezależnie od adresu, ale zwykły aparat telefonu otworzy adres zapisany w kodzie. Jeśli później przejdziesz na hosting (etap 8), wydrukuj etykiety ponownie albo od razu ustal stały adres.

**Jak sprawdzić:** na czystym komputerze (albo innym koncie Windows) skopiuj folder `publish`, uzupełnij `appsettings.Production.json`, kliknij `URUCHOM-APLIKACJE.bat` → logowanie, skan z telefonu w tej samej sieci Wi-Fi.

### Etap 8 (krok nauki, później) – Docker i hosting → patrz [rozdział 7](#7-hosting-backendu-krok-po-kroku)

Robisz go, gdy etapy 0–7b działają. Czego się nauczysz: Dockerfile (budowanie wieloetapowe), obrazy i kontenery, zmienne środowiskowe w chmurze, wdrażanie z GitHuba, health check. Efekt do portfolio: link do działającej wersji w README.

### Etap 9 – Dokumentacja i nazewnictwo

- README: nowa instrukcja uruchomienia (dev z Supabase), wdrożenie, zmienne środowiskowe, bez haseł.
- `STRUKTURA_PROJEKTU.md`: poprawny link do repo, aktualne opisy plików.
- Prawdziwy `CHANGELOG.md` (zamiast szablonów VS).
- *Opcjonalnie, na końcu (etap 9b – ✅ zrobione):* zmiana nazw dawnych projektów `AngularApp1.Server` → `SystemKluczykowy.Api`, `angularapp1.client` → `system-kluczykowy-web`. Dotyka wielu plików – robione jako osobny commit, gdy wszystko inne działało.

### Etap 10 (opcjonalny) – Ulepszenia

- Panel admina „Konta”: dodaj/wyłącz pracownika, reset hasła.
- Odświeżanie na żywo przez SignalR zamiast odpytywania co 3 s.
- Model `Vehicle` (auto) + `Key` (klucz) zamiast `Car` = klucz.
- Logi strukturalne (Serilog) + log audytowy akcji admina.
- Eksport historii do CSV/Excel.

---

## 6. Supabase krok po kroku

### 6.1 Założenie projektów
1. Konto na supabase.com → **New project** ×2: `kluczyki-dev`, `kluczyki-prod`.
2. **Region: Central EU (Frankfurt)** – dane pracowników zostają w UE (RODO), mniejsze opóźnienia.
3. Silne hasło bazy – zapisz w menedżerze haseł, **nie** w repo.
4. Jeśli kreator pozwala: **wyłącz Data API** albo zaznacz, żeby tabele w `public` nie były automatycznie wystawiane. Nasza aplikacja łączy się bezpośrednio z Postgresem i Data API nie potrzebuje.

### 6.2 Zabezpieczenie Data API (ważne!)

Supabase domyślnie wystawia tabele ze schematu `public` przez REST (`/rest/v1/...`). Klucz `anon` jest z założenia publiczny – jeśli tabela nie ma RLS i ma uprawnienia dla `anon`, **każdy może ją odczytać**. Dlatego po pierwszej migracji uruchom w SQL Editorze:

```sql
-- Włącz RLS bez polityk = nikt przez Data API nie ma dostępu.
-- Backend łączy się jako właściciel tabel i RLS go nie blokuje.
alter table public.cars      enable row level security;
alter table public.car_logs  enable row level security;
alter table public.users     enable row level security;
alter table public."__EFMigrationsHistory" enable row level security;

-- Dodatkowo odbierz uprawnienia rolom API
revoke all on all tables in schema public from anon, authenticated;
```

Sprawdź potem w panelu **Advisors → Security Advisor** – nie powinno być ostrzeżeń „RLS disabled”.

### 6.3 Connection string

Dashboard → **Connect** → wybierz **Session pooler** (port **5432**). Dlaczego ten:
- połączenie bezpośrednie (`db.<ref>.supabase.co`) działa tylko po IPv6, a wiele hostingów i sieci domowych ma tylko IPv4,
- tryb transakcyjny (6543) nie wspiera wszystkich funkcji sesji, a dla stale działającego backendu nie jest potrzebny.

Zamiana adresu URI z panelu na format Npgsql:
```
Host=aws-X-eu-central-1.pooler.supabase.com;Port=5432;Database=postgres;
Username=postgres.<PROJECT-REF>;Password=<HASLO>;SSL Mode=Require;Maximum Pool Size=10
```
(`Host` i `Username` skopiuj dokładnie z panelu – różnią się między projektami.)

Ustaw go jako **user-secret** (dev) i **zmienną środowiskową** `ConnectionStrings__DefaultConnection` (prod).

### 6.4 Utworzenie schematu
```bash
cd SystemKluczykowy.Api
dotnet ef database update      # na bazie dev (connection string z user-secrets)
```
Albo po prostu start aplikacji – `Migrate()` wykona migrację. Potem kroki z 6.2.

### 6.5 Przeniesienie danych z lokalnej bazy

> **Decyzja (etap 7):** baza w Supabase została założona **od zera** – dane z lokalnej bazy nie były przenoszone, a skrypty eksportu/importu usunięto w etapie 9 (zostały w historii Gita, commit `29ff80c`). Poniższy opis zostaje jako instrukcja na wypadek migracji danych w przyszłości.

Tylko dane (schemat tworzy migracja). Przykład z `psql` (instaluje się razem z PostgreSQL/pgAdmin):

```bash
# 1) eksport z lokalnej bazy
psql -h localhost -U postgres -d system_kluczykowy -c "\copy (select * from cars) to 'cars.csv' csv header"
psql -h localhost -U postgres -d system_kluczykowy -c "\copy (select * from car_logs) to 'car_logs.csv' csv header"

# 2) import do Supabase (session pooler)
psql "host=<POOLER-HOST> port=5432 dbname=postgres user=postgres.<REF> sslmode=require" \
  -c "\copy cars(\"Id\",\"Brand\",\"Model\",...) from 'cars.csv' csv header"
```
Dokładną listę kolumn i kolejność wygeneruje agent w etapie 7 (prompt 7). Po imporcie przestaw liczniki identyfikatorów:
```sql
select setval(pg_get_serial_sequence('cars','Id'),     (select max("Id") from cars));
select setval(pg_get_serial_sequence('car_logs','id'), (select max(id) from car_logs));
```

Alternatywa: zacząć od pustej bazy (seed przykładowych aut) – jeśli dane lokalne były tylko testowe.

### 6.6 Kopie zapasowe

Free plan **nie ma automatycznych backupów**. Minimum: cotygodniowy `pg_dump` bazy prod (ręcznie lub GitHub Action z sekretem). Na Pro ($25/mies.) są dzienne backupy z 7-dniową retencją.

---

## 7. Hosting backendu krok po kroku

> To jest etap 8 – **krok nauki po ustabilizowaniu aplikacji**. Do tego czasu wystarcza `.exe` z etapu 7b.

### 7.1 Opcje

| Opcja | Koszt | Plusy | Minusy |
|---|---|---|---|
| **Render – free (Docker)** | 0 zł | HTTPS i adres `*.onrender.com` w zestawie, deploy z GitHuba | usypia po 15 min bez ruchu, pierwsze wejście ~1 min |
| Render – Starter | ok. $7/mies. | zawsze włączony | płatny |
| Azure App Service F1 | 0 zł | natywny .NET | 60 min CPU/dzień, bez SLA, „nie do produkcji” wg Microsoftu |
| **Serwer / VM firmy (IIS lub Docker)** | 0 zł dodatkowo | dane pod kontrolą firmy, bez usypiania | ktoś musi go utrzymać, potrzebny certyfikat HTTPS |

**Rekomendacja:** na pokaz i pilotaż – **Render free + Supabase free**. Do realnego użycia w firmie – Render Starter lub serwer firmy (+ Supabase Pro, jeśli dane mają mieć backupy). **Zapytaj opiekuna praktyk**, czy firma zgadza się na trzymanie danych w zewnętrznej chmurze – to decyzja firmy, nie techniczna.

### 7.2 Dockerfile (szkic – agent dopracuje w etapie 8)

```dockerfile
# 1) Build Angulara
FROM node:22 AS client
WORKDIR /client
COPY system-kluczykowy-web/package*.json ./
RUN npm ci
COPY system-kluczykowy-web/ ./
RUN npm run build

# 2) Build i publish .NET
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY SystemKluczykowy.Api/ SystemKluczykowy.Api/
RUN dotnet publish SystemKluczykowy.Api/SystemKluczykowy.Api.csproj -c Release -o /app -p:SkipSpaBuild=true
COPY --from=client /client/dist/system-kluczykowy-web/browser/ /app/wwwroot/

# 3) Obraz uruchomieniowy
FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /app .
ENTRYPOINT ["dotnet", "SystemKluczykowy.Api.dll"]
```

`ProjectReference` do `system-kluczykowy-web.esproj` w `.csproj` trzeba uwarunkować (`Condition="'$(SkipSpaBuild)' != 'true'"`), żeby `dotnet publish` w kontenerze nie próbował budować frontendu przez SDK JavaScript. Visual Studio dalej będzie działać jak teraz.

### 7.3 Konfiguracja na Renderze
1. New → **Web Service** → repozytorium z GitHuba → **Docker**.
2. Zmienne środowiskowe:
   - `ASPNETCORE_ENVIRONMENT=Production`
   - `ConnectionStrings__DefaultConnection=...` (session pooler prod)
   - `Authentication__JwtKey=...` (nowy, inny niż dev)
   - `Seed__AdminPassword=...` (tylko na pierwszy start, potem usunąć)
   - port: sprawdź w dokumentacji Render, na jakim porcie platforma oczekuje usługi, i ustaw `ASPNETCORE_HTTP_PORTS` na tę wartość.
3. Health check path: `/health`.

### 7.4 Endpoint `/health` i „budzik”
```csharp
app.MapGet("/health", async (AppDbContext db) =>
    await db.Database.CanConnectAsync() ? Results.Ok("ok") : Results.StatusCode(503));
```
Darmowy pinger (np. cron-job.org) co 10–14 min **w godzinach pracy** wywołuje `/health`. Jedno wywołanie robi dwie rzeczy: budzi backend na Renderze i robi zapytanie do bazy, więc Supabase nie uzna projektu za nieaktywny i go nie wstrzyma.

### 7.5 HTTPS i kamera
Render daje HTTPS automatycznie → `window.isSecureContext` jest prawdziwe → skaner działa na telefonach. `UseHttpsRedirection` zostaje włączone (usuwamy `"UseHttpsRedirection": false` z `appsettings.Production.json`).

### 7.6 Etykiety QR – na samym końcu
1. Ustaw `environment.prod.ts → publicBaseUrl = 'https://<twoja-usluga>.onrender.com'` (albo domena firmy).
2. Zbuduj i wdroż.
3. Dopiero teraz w panelu admina **wygeneruj ZIP z etykietami** i wydrukuj.

Jeśli adres się kiedyś zmieni: skaner w aplikacji dalej zadziała (wyciąga sam kod z adresu), ale zwykły aparat telefonu otworzy stary adres. Dlatego warto od razu użyć docelowej domeny.

---

## 8. O czym łatwo zapomnieć

Odpowiedź na pytanie „czy o czymś pominąłem?”:

- [ ] **Supabase to tylko baza** – backend działa na Twoim komputerze (`.exe`, etap 7b), więc aplikacja jest dostępna tylko wtedy, gdy komputer jest włączony. Praca 24/7 = hosting (etap 8).
- [ ] **`appsettings.Production.json` obok `.exe` nie trafia do Gita** – user-secrets nie działają w trybie Production.
- [ ] **HTTPS jest obowiązkowy** – bez niego kamera na telefonie nie ruszy.
- [ ] **Etykiety QR drukować po ustaleniu docelowego adresu** – kod zawiera adres strony.
- [ ] **Supabase free usypia projekt po tygodniu bez aktywności** – pinger `/health` albo plan Pro.
- [ ] **Render free usypia usługę po 15 min** – pierwsze wejście rano trwa ok. minuty.
- [ ] **Brak backupów na free** – zaplanuj `pg_dump`.
- [ ] **Data API Supabase** – RLS + `revoke` (rozdział 6.2), inaczej tabele mogą być czytelne z publicznym kluczem.
- [ ] **IPv4 vs IPv6** – używaj Session poolera, nie połączenia bezpośredniego.
- [ ] **Nowe sekrety** – klucz JWT i hasła inne niż te, które są w historii Gita; osobne dla dev i prod.
- [ ] **Konto admina w produkcji** – hasło ze zmiennej, konta testowe tylko w dev.
- [ ] **Zgoda firmy i RODO** – w historii są imiona i godziny pobrań kluczy (dane osobowe); region UE; zapytaj opiekuna.
- [ ] **Przeniesienie danych** – albo import z lokalnej bazy, albo świadomy start od zera.
- [ ] **Osobna baza dev i prod** – testy nie mogą psuć danych firmowych.
- [ ] **Strefa czasowa** – serwer działa w UTC; daty w bazie zostają w UTC, przeglądarka pokazuje czas lokalny (tak jest teraz – nie zmieniać).
- [ ] **Kto będzie utrzymywał aplikację po praktykach** – README z instrukcją wdrożenia i listą zmiennych środowiskowych.

---

## 9. Koszty i limity

| Usługa | Plan | Koszt | Limity istotne dla projektu |
|---|---|---|---|
| Supabase | Free | 0 zł | 500 MB bazy na projekt (wystarczy na lata), 2 aktywne projekty, pauza po tygodniu bez aktywności, brak backupów |
| Supabase | Pro | $25/mies. | bez pauzy, dzienne backupy (7 dni) |
| Render | Free | 0 zł | usypianie po 15 min, 750 h/mies. na workspace (jedna usługa 24/7 się mieści) |
| Render | Starter | ok. $7/mies. | zawsze włączony |

Na pilotaż: **0 zł**. Na stałe użycie w firmie: ok. **$7–32/mies.** albo serwer firmy.

---

## 10. Słowniczek

| Pojęcie | Wyjaśnienie |
|---|---|
| **JWT** | Token po zalogowaniu. Podpisany kluczem serwera – kto zna klucz, może wystawić dowolny token. Dlatego klucz musi być tajny. |
| **User-secrets** | Mechanizm .NET do trzymania sekretów deweloperskich poza folderem projektu (nie trafiają do Gita). |
| **Zmienne środowiskowe** | Konfiguracja ustawiana na serwerze; `A__B` w zmiennej = `A:B` w `appsettings.json`. |
| **CORS** | Reguły, które strony mogą wysyłać zapytania do API z przeglądarki. Gdy frontend i API są pod jednym adresem – niepotrzebne. |
| **Race condition (wyścig)** | Dwie operacje w tym samym momencie, wynik zależy od tego, która „wygra”. U nas: dwie osoby zabierają ten sam klucz. |
| **Token współbieżności / xmin** | Wersja wiersza; zapis się nie uda, jeśli ktoś zmienił wiersz w międzyczasie. |
| **Transakcja** | Grupa zmian w bazie wykonywana „wszystko albo nic”. |
| **Migracja EF** | Plik C# opisujący zmianę schematu bazy; `dotnet ef migrations add` / `database update`. |
| **Snapshot migracji** | Zapis „jak według EF wygląda baza”. Gdy nie zgadza się z modelem – kolejne migracje są błędne. |
| **Pooler (Supavisor)** | Pośrednik Supabase, który współdzieli połączenia z bazą i daje adres IPv4. |
| **RLS** | Row Level Security – reguły w Postgresie, kto może widzieć/zmieniać wiersze. Włączone bez reguł = dostęp tylko dla właściciela tabel. |
| **Data API** | Automatyczne REST API Supabase do tabel. My go nie używamy, więc je blokujemy. |
| **Lazy loading** | Ładowanie części aplikacji Angular dopiero, gdy użytkownik na nią wejdzie – mniejszy plik startowy. |
| **Budżet buildu** | Limit rozmiaru plików w `angular.json`; przekroczenie limitu błędu przerywa build. |
| **Health check** | Adres (`/health`) zwracający „OK”, gdy aplikacja i baza działają – używany przez hosting i pinger. |
| **CI** | Automatyczne budowanie i testowanie przy każdym pushu (GitHub Actions). |

---

## 11. Checklista przed oddaniem do użytku

**Bezpieczeństwo**
- [ ] W repo brak sekretów (`git grep -i "password\|jwtkey"` nic nie zwraca poza pustymi wartościami)
- [ ] Nowy klucz JWT w prod, inny niż w dev
- [ ] Limit prób logowania działa (6. próba w minucie → 429)
- [ ] Supabase Security Advisor bez ostrzeżeń RLS
- [ ] Konta testowe nie istnieją w prod

**Funkcje**
- [ ] Zabranie / oddanie przez skan na telefonie (HTTPS)
- [ ] Dwie osoby jednocześnie zabierają ten sam klucz → jedna dostaje komunikat o konflikcie
- [ ] Zgubienie klucza w użyciu → historia zamknięta
- [ ] Pracownik oddaje zgubiony klucz → historia: FOUND + RETURN
- [ ] Zmiana tablic + restart → kod QR bez zmian
- [ ] Wygasła sesja → automatyczne przejście do logowania

**Uruchamianie (etap 7b)**
- [ ] `URUCHOM-DEV.bat` startuje API i frontend jednym kliknięciem
- [ ] `ZBUDUJ-EXE.bat` tworzy folder `publish`, `.exe` startuje na komputerze bez .NET
- [ ] Telefon w tej samej sieci Wi-Fi łączy się po HTTPS i skanuje kod

**Wdrożenie**
- [ ] `npm run build` (production) i `dotnet test` przechodzą w CI
- [ ] *(etap 8)* `/health` zwraca 200, pinger skonfigurowany
- [ ] Backup bazy prod wykonany i sprawdzony (odtworzenie na dev)
- [ ] Etykiety QR wydrukowane z docelowym adresem
- [ ] README opisuje uruchomienie, wdrożenie i zmienne środowiskowe
