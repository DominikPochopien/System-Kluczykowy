# System Kluczykowy

[![CI](https://github.com/DominikPochopien/System-Kluczykowy/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/DominikPochopien/System-Kluczykowy/actions/workflows/ci.yml)
![.NET 10](https://img.shields.io/badge/.NET-10-512BD4?logo=dotnet&logoColor=white)
![Angular 21](https://img.shields.io/badge/Angular-21-DD0031?logo=angular&logoColor=white)
![PostgreSQL – Supabase](https://img.shields.io/badge/PostgreSQL-Supabase-3FCF8E?logo=supabase&logoColor=white)

**Kto ma teraz kluczyki do firmowego auta?** System Kluczykowy zastępuje papierowy zeszyt przy szafce
z kluczami. Pracownik skanuje telefonem kod QR na breloku i jednym kliknięciem zabiera albo oddaje klucz.
Administrator na bieżąco widzi, który klucz leży w szafce, kto go ma i od kiedy, a także który zaginął.

![Panel administratora – rejestr kluczy (tryb ciemny)](docs/screenshots/02-panel-admin-ciemny.png)

| Etykieta QR do wydruku | Inwentaryzacja – porównanie szafki z systemem |
| :---: | :---: |
| ![Generowanie kodu QR](docs/screenshots/05-generuj-qr.png) | ![Wynik inwentaryzacji](docs/screenshots/12-wynik-raportu.png) |

Więcej zrzutów jest w [galerii](#galeria).

---

## Spis treści

- [Funkcje](#funkcje)
- [Stack technologiczny](#stack-technologiczny)
- [Architektura](#architektura)
- [Ciekawe rozwiązania techniczne](#ciekawe-rozwiązania-techniczne)
- [Uruchomienie lokalne (DEV)](#uruchomienie-lokalne-dev)
- [Gotowa aplikacja (.exe) w sieci Wi-Fi](#gotowa-aplikacja-exe-w-sieci-wi-fi)
- [Konfiguracja](#konfiguracja)
- [Konta i konto demo](#konta-i-konto-demo)
- [Testy i CI](#testy-i-ci)
- [Galeria](#galeria)
- [Czego się nauczyłem](#czego-się-nauczyłem)
- [Plany rozwoju](#plany-rozwoju)
- [Gdy coś nie działa](#gdy-coś-nie-działa)
- [Kontekst i autor](#kontekst-i-autor)

---

## Funkcje

### Dla pracownika
- **Zabierz / Oddaj** – skan kodu QR aparatem telefonu (w przeglądarce, bez instalowania aplikacji) albo wpis kodu z breloka.
- **Przejęcie klucza** od innej osoby z notatką (np. „przekazany na parkingu”). Poprzednia sesja zamyka się w historii automatycznie.
- **Zwrot zgubionego klucza** – system dopisuje do historii zdarzenie „odnaleziony” i zwrot.
- Zwykły aparat telefonu otwiera adres zapisany w kodzie QR i od razu pokazuje ekran danego klucza.

### Dla administratora
- **Rejestr floty** z liczbami: wszystkie / dostępne / w użyciu / zagubione, filtry po marce i rodzaju klucza (oryginalny / zapasowy).
- **Dodawanie kluczy**: pojedynczo albo od razu w parze oryginał + zapas, edycja tablic, usuwanie (klucza z historią albo w użyciu nie da się usunąć – historia zostaje kompletna).
- **Etykiety QR do druku**: pojedyncze PNG albo ZIP dla całej floty.
- **Historia klucza z 30 dni**: kto zabrał, kto oddał, przejęcia, zgubienia i odnalezienia.
- **Notatki** do bieżącego użycia klucza, oznaczanie kluczy jako zagubione lub znalezione, zwrot w imieniu pracownika.
- **Inwentaryzacja**: kolejne skanowanie kluczy w szafce, raport rozbieżności („brakujące”, „do sprawdzenia”) i poprawianie statusów jednym kliknięciem.
- Jasny i ciemny motyw, układ dopasowany do telefonu.

---

## Stack technologiczny

| Warstwa | Technologie |
| :--- | :--- |
| **Backend** | .NET 10, ASP.NET Core 10 (Web API, C#), Entity Framework Core 10 + Npgsql 10.0, JWT Bearer, wbudowany rate limiting, `PasswordHasher` (PBKDF2), ProblemDetails, OpenAPI (tylko w DEV) |
| **Frontend** | Angular 21.2 (TypeScript 5.9, SCSS, RxJS 7.8, sygnały, lazy loading), html5-qrcode 2.3 (skaner), qrcode 1.5 (etykiety), JSZip 3.10 (paczka etykiet), font Manrope lokalnie (`@fontsource`) |
| **Baza danych** | PostgreSQL w **Supabase** (region UE, session pooler, SSL), migracje EF Core, Row Level Security |
| **Testy** | xUnit v3 + **Testcontainers** 4.17 (PostgreSQL 17 w Dockerze), Vitest 4 + jsdom |
| **CI / narzędzia** | GitHub Actions, `dotnet-ef` 10 (manifest narzędzi), solucja `.slnx`, skrypty `.bat` / PowerShell |

---

## Architektura

```mermaid
flowchart LR
    subgraph Klienci
        PC["Przeglądarka na PC<br/>(panel administratora)"]
        TEL["Telefon pracownika<br/>(skaner QR / aparat)"]
    end

    subgraph Serwer["Jeden proces: SystemKluczykowy.Api"]
        API["ASP.NET Core 10 Web API<br/>JWT · rate limiting · /health"]
        WEB["Angular 21<br/>(pliki statyczne w wwwroot)"]
    end

    DB[("Supabase PostgreSQL<br/>region UE · RLS")]

    PC -- HTTPS --> Serwer
    TEL -- "HTTPS (wymagane przez kamerę)" --> Serwer
    API -- "EF Core + Npgsql<br/>SSL, session pooler :5432" --> DB
```

- W produkcji frontend jest serwowany przez backend (`dotnet publish` buduje Angulara i wkłada go do `wwwroot`): jedna usługa, jeden adres, brak CORS.
- W trybie DEV Angular działa na `ng serve` (https://localhost:4200) i przekazuje `/api` do API przez proxy (`src/proxy.conf.js`).
- Supabase służy wyłącznie jako zarządzany PostgreSQL. Data API Supabase (REST) jest zamknięte przez RLS, a cała logika jest w C#.

```
SystemKluczykowy.slnx
├── SystemKluczykowy.Api/          backend: Controllers, Services (CarStore, UserService, JwtService), Data, Models, Migrations
├── SystemKluczykowy.Api.Tests/    testy integracyjne na PostgreSQL (Testcontainers)
├── system-kluczykowy-web/         frontend Angular (src/app: admin, inventory, scanner, key-details, login, home)
├── docs/                          plan naprawy, Supabase (01_security.sql), zrzuty ekranu, prezentacja
├── scripts/                       skrypty pomocnicze (certyfikat, połączenie z Supabase, start .exe)
├── URUCHOM-DEV.bat                tryb programowania – API + frontend jednym kliknięciem
└── ZBUDUJ-EXE.bat                 gotowa aplikacja: publish\SystemKluczykowy.Api.exe
```

Szczegółowa mapa plików: [`STRUKTURA_PROJEKTU.md`](STRUKTURA_PROJEKTU.md).

---

## Ciekawe rozwiązania techniczne

**1. Blokada współbieżności (`xmin`) – dwie osoby nie zabiorą tego samego klucza.**
Właściwość `Car.Version` z `[Timestamp]` Npgsql mapuje na systemową kolumnę PostgreSQL `xmin`, która zmienia się przy każdej modyfikacji wiersza. Nie trzeba do tego dodatkowej kolumny ani migracji. Gdy dwa telefony w tej samej sekundzie zabierają ten sam klucz, druga transakcja dostaje `DbUpdateConcurrencyException`. [`ConcurrencyConflictFilter`](SystemKluczykowy.Api/Controllers/ConcurrencyConflictFilter.cs) zamienia go na **409 Conflict** z komunikatem „Ktoś właśnie zmienił ten klucz”. Scenariusz sprawdza test `Take_TwoConcurrentContexts_ExactlyOneSucceeds` na prawdziwym PostgreSQL.

**2. Atomowe operacje z historią.**
Każda operacja w [`CarStore`](SystemKluczykowy.Api/Services/CarStore.cs) najpierw waliduje dane, potem zmienia stan klucza, dopisuje wpisy historii (`TAKE`, `RETURN`, `FORCE_RETURN`, `LOST`, `FOUND`) i kończy się **jednym** `SaveChanges()`, czyli jedną transakcją. Stan klucza i historia nie mogą się rozjechać. Przykładowo zbyt długa notatka przy przejęciu nie zostawia „połowy” zmian. Para kluczy oryginał + zapas powstaje w jednym żądaniu (`POST /api/cars/pair`).

**3. JWT + rate limiting.**
Logowanie wydaje token JWT ważny 12 h. Klucz podpisu nie znajduje się w repozytorium, a aplikacja nie wystartuje z kluczem krótszym niż 32 znaki. Endpoint logowania ma limit **5 prób na minutę z jednego IP** (wbudowany `RateLimiter` ASP.NET Core, odpowiedź 429). Nagłówki `X-Forwarded-For` są brane pod uwagę tylko za zaufanym proxy, żeby nie dało się obejść limitu. Frontend sprawdza `exp` tokena, a interceptor po odpowiedzi 401 wylogowuje użytkownika z komunikatem „Sesja wygasła”. Hasła są w tabeli `users` jako hash PBKDF2 z solą.

**4. RLS w Supabase.**
Supabase domyślnie wystawia tabele przez publiczne REST API. Skrypt [`docs/supabase/01_security.sql`](docs/supabase/01_security.sql) włącza **Row Level Security bez polityk** (nikt przez Data API nie widzi wierszy) i dodatkowo odbiera uprawnienia rolom `anon` / `authenticated`. Backend łączy się jako właściciel tabel, więc RLS go nie blokuje.

**5. Stabilne kody QR.**
Kod QR jest nadawany **raz**, przy tworzeniu klucza: unikalny indeks i walidacja formatu (`^[A-Za-z0-9-]{3,50}$`, numer klucza `K-O-xx` / `K-Z-xx`). Później nic go automatycznie nie przelicza, nawet zmiana tablic rejestracyjnych, co pokrywają testy `Update_ChangedRegistration_KeepsQrCodes` i `Update_WithoutQrCode_KeepsQrCode`. Dzięki temu wydrukowane naklejki zostają ważne. Adres zapisany w kodzie pochodzi z konfiguracji (`App:PublicBaseUrl`) albo z wykrytego adresu IP komputera w sieci lokalnej.

**6. Skaner QR w przeglądarce.**
Wspólny `QrCameraService` (html5-qrcode) obsługuje skaner pracownika i inwentaryzację: tylną kamerę, brak zgody na kamerę i tryb ręczny. Kamera wymaga HTTPS, dlatego zarówno tryb DEV, jak i `.exe` działają po HTTPS, także dla telefonu w tej samej sieci Wi-Fi (certyfikat z `dotnet dev-certs`). Biblioteki skanera i etykiet ładują się leniwie, dopiero na trasach, które ich używają.

**7. Testy na Testcontainers.**
Testy backendu uruchamiają prawdziwy **PostgreSQL 17 w kontenerze Dockera**. Baza w pamięci nie wystarczy, bo nie ma `xmin` ani prawdziwych transakcji. Testy obejmują zabranie, zwrot, przejęcie, zgubienie klucza w użyciu, zwrot zgubionego klucza przez pracownika, równoczesne zabranie i logowanie (konto wyłączone, złe hasło).

**8. CI w GitHub Actions.**
Każdy push uruchamia: `dotnet build`, `dotnet test` (Testcontainers na `ubuntu-latest`), `npm ci`, produkcyjny `ng build` z budżetami rozmiaru, testy Vitest i `npm audit`. Pipeline nie potrzebuje żadnych sekretów.

**Do tego:** czytelny start bez stack trace'ów ([`StartupConfigurationCheck`](SystemKluczykowy.Api/StartupConfigurationCheck.cs) wypisuje po polsku, którego ustawienia brakuje), endpoint `/health` sprawdzający połączenie z bazą, błędy API w formacie ProblemDetails z polem `message` dla użytkownika.

---

## Uruchomienie lokalne (DEV)

**Wymagania:** .NET SDK 10, Node.js LTS (z npm 11), konto Supabase (darmowy plan wystarczy). Docker jest potrzebny tylko do testów backendu.

**1. Baza w Supabase.** Utwórz projekt (region **Central EU**), a potem w **Connect → Session pooler** odczytaj host (`*.pooler.supabase.com`) i użytkownika (`postgres.<PROJECT-REF>`). Szczegóły i format connection stringa: [`docs/supabase/README.md`](docs/supabase/README.md).

**2. Połączenie i tabele.** Dwuklik **`scripts\POLACZ-SUPABASE.bat`**. Skrypt pyta o host, użytkownika i hasło, zapisuje connection string w **user-secrets** (poza repozytorium) i tworzy tabele migracją EF. Przy kolejnym uruchomieniu Enter zostawia obecny host i użytkownika. Ręcznie, w folderze `SystemKluczykowy.Api`:
```bash
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Host=<HOST>;Port=5432;Database=postgres;Username=<postgres.REF>;Password=<HASLO>;SSL Mode=Require;Maximum Pool Size=10"
```

**3. Zabezpieczenie Data API.** Supabase → **SQL Editor** → wklej [`docs/supabase/01_security.sql`](docs/supabase/01_security.sql) → **Run**.

**4. Pozostałe sekrety** (w folderze `SystemKluczykowy.Api`):
```bash
dotnet user-secrets set "Authentication:JwtKey" "<losowy tekst, min. 32 znaki>"
dotnet user-secrets set "Seed:AdminPassword" "<hasło konta admin>"
dotnet user-secrets set "Seed:TestUsersPassword" "<wspólne hasło kont testowych>"   # opcjonalnie
```
Klucz JWT wygenerujesz w PowerShellu:
```powershell
$b = New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)
```

**5. Start.** Dwuklik **`URUCHOM-DEV.bat`**. Otworzą się dwa okna:
- **API**: `dotnet run --launch-profile api` (https://localhost:7181),
- **Frontend**: `npm start` (Angular z automatycznym odświeżaniem; bez `node_modules` najpierw wykona się `npm ci`).

Skrypt czeka, aż frontend zacznie odpowiadać, i otwiera **https://localhost:4200**. Telefon w tej samej sieci Wi-Fi: adres **Network** z okna Frontend, np. `https://192.168.x.x:4200` (zaakceptuj ostrzeżenie o certyfikacie). Z Visual Studio: otwórz `SystemKluczykowy.slnx` i uruchom (F5) profil `https`.

**Zmiana schematu bazy** – tylko przez nową migrację:
```bash
dotnet tool restore                      # raz – dotnet-ef z dotnet-tools.json
cd SystemKluczykowy.Api
dotnet ef migrations add NazwaZmiany
```
Migracje wykonują się same przy starcie aplikacji.

---

## Gotowa aplikacja (.exe) w sieci Wi-Fi

Tryb do pokazu i codziennego używania: jeden plik `.exe` (API + Angular), który działa na komputerze **bez zainstalowanego .NET**.

> Baza jest w chmurze, ale sama aplikacja działa na Twoim komputerze. Jest dostępna tylko wtedy, gdy komputer jest włączony, a okno aplikacji otwarte. Działanie 24/7 wymaga hostingu (patrz [plany rozwoju](#plany-rozwoju)).

1. **Budowanie** – dwuklik **`ZBUDUJ-EXE.bat`** (na komputerze z .NET SDK i Node.js). Skrypt wykonuje `dotnet publish SystemKluczykowy.Api -c Release -r win-x64 --self-contained`, a publish sam buduje Angulara. Wynik ląduje w `publish\` (ok. 120 MB, w `.gitignore`). Lokalne pliki `publish\appsettings.Production.json` i `publish\cert.pfx` **nigdy nie są nadpisywane**.
2. **Konfiguracja** – skopiuj `publish\appsettings.Production.example.json` jako `publish\appsettings.Production.json` i uzupełnij wartości (tabela w sekcji [Konfiguracja](#konfiguracja)). Ten plik zostaje tylko lokalnie, bo user-secrets nie działają w trybie Production. Użyj **osobnego** projektu Supabase i **innego** klucza JWT niż w DEV.
3. **Certyfikat HTTPS dla telefonów** – dwuklik **`scripts\UTWORZ-CERTYFIKAT.bat`**. Skrypt pyta o hasło i tworzy `publish\cert.pfx` (`dotnet dev-certs https -ep`). To samo hasło wpisz w `Kestrel:Endpoints:Https:Certificate:Password`. Certyfikat jest wystawiony na `localhost`, więc telefon raz pokaże ostrzeżenie do zaakceptowania.
4. **Zapora Windows** – przy pierwszym starcie zezwól na dostęp w **sieciach prywatnych**. Sieć Wi-Fi musi mieć w Windows profil „Prywatna”.
5. **Start** – dwuklik **`publish\URUCHOM-APLIKACJE.bat`**. Skrypt wypisuje adres **https://&lt;IP komputera&gt;:5001** i otwiera go w przeglądarce. Ten sam adres wpisujesz na telefonie w tej samej sieci Wi-Fi. Zamknięcie okna zatrzymuje aplikację.
6. **Etykiety QR** – przed drukiem ustaw w routerze stały adres IP komputera i wpisz go w `App:PublicBaseUrl`. Kod zawiera adres strony, a po zmianie IP naklejki otwierałyby zły adres. Panel „Generuj kod QR” pokazuje, jaki adres trafi do kodów.

Aktualizacja: zamknij okno aplikacji i uruchom `ZBUDUJ-EXE.bat` ponownie.

---

## Konfiguracja

Sekrety nie są przechowywane w żadnym pliku w repozytorium. **DEV:** `dotnet user-secrets`. **EXE:** `publish\appsettings.Production.json`. **Hosting:** zmienne środowiskowe z podwójnym podkreślnikiem (np. `Authentication__JwtKey`). Wzory: [`appsettings.Example.json`](SystemKluczykowy.Api/appsettings.Example.json), [`appsettings.Production.example.json`](SystemKluczykowy.Api/appsettings.Production.example.json).

| Klucz | Wymagany | Opis |
| :--- | :---: | :--- |
| `ConnectionStrings:DefaultConnection` | tak | connection string Npgsql do Supabase (Session pooler, port 5432, `SSL Mode=Require`) |
| `Authentication:JwtKey` | tak | klucz podpisu tokenów, losowy, min. 32 znaki; osobny dla DEV i produkcji |
| `Authentication:JwtIssuer` | – | wystawca i odbiorca tokena (domyślnie `SystemKluczykowy`) |
| `Authentication:JwtExpireMinutes` | – | ważność tokena w minutach (domyślnie 720 = 12 h) |
| `Seed:AdminPassword` | przy 1. starcie | hasło konta `admin` tworzonego, gdy tabela `users` jest pusta (min. 8 znaków); potem można usunąć |
| `Seed:TestUsersPassword` | – | tylko Development: wspólne hasło kont testowych (min. 8 znaków) |
| `App:PublicBaseUrl` | – | stały adres zapisywany w kodach QR, np. `https://192.168.1.50:5001`; pusty = IP komputera wykryte automatycznie |
| `Kestrel:Endpoints:Https:Url` | EXE | adres nasłuchu, np. `https://0.0.0.0:5001` (cała sieć lokalna) |
| `Kestrel:Endpoints:Https:Certificate:Path` / `Password` | EXE | ścieżka do `cert.pfx` (względem folderu `publish`) i jego hasło |
| `UseHttpsRedirection` | – | przekierowanie na HTTPS (domyślnie włączone poza Development) |
| `ForwardedHeaders:Enabled` | – | `true` tylko za reverse proxy (np. hosting w chmurze); domyślnie `false` |

Gdy brakuje wymaganej wartości albo zostawiono przykładową wartość ze wzoru, aplikacja nie startuje i wypisuje po polsku, co i gdzie uzupełnić.

---

## Konta i konto demo

Konta są w tabeli `users` (rola `Admin` albo `Pracownik`, hasła jako hash PBKDF2). W repozytorium nie ma żadnych haseł ani domyślnych kont:

- **`admin`** – powstaje przy pierwszym starcie na pustej bazie, z hasłem z `Seed:AdminPassword`.
- **Konta testowe (demo)** – `pracownik`, `dominik`, `michal`, `agnieszka` (rola Pracownik) tworzy aplikacja **tylko w środowisku Development**, jeśli ustawisz `Seed:TestUsersPassword`. Wszystkie dostają to samo, wybrane przez Ciebie hasło. W Development aplikacja dodaje też przykładowe auta, więc od razu jest co pokazać.

Seed nie zmienia istniejących kont. Konto wyłączone (`IsActive = false`) nie może się zalogować, a jego historia zostaje.

---

## Testy i CI

```bash
dotnet test --project SystemKluczykowy.Api.Tests     # wymaga uruchomionego Dockera (Testcontainers)
cd system-kluczykowy-web
npm test -- --watch=false                            # Vitest
npm run build                                        # build produkcyjny z budżetami rozmiaru
```

Ten sam zestaw uruchamia [GitHub Actions](.github/workflows/ci.yml) przy każdym pushu.

---

## Galeria

| | |
| :---: | :---: |
| ![Logowanie](docs/screenshots/01-logowanie.png) <br/> Logowanie | ![Panel administratora – tryb jasny](docs/screenshots/03-panel-admin-jasny.png) <br/> Panel administratora – tryb jasny |
| ![Dodawanie klucza](docs/screenshots/04-dodaj-klucz.png) <br/> Dodawanie klucza | ![Skaner QR](docs/screenshots/06-skaner-qr.png) <br/> Skaner QR pracownika |
| ![Zapisywanie kodów QR](docs/screenshots/07-zapisywanie-kodow-qr.png) <br/> Zapisywanie etykiet QR | ![Historia kluczy](docs/screenshots/08-historia-kluczy.png) <br/> Historia klucza |
| ![Notatki](docs/screenshots/09-notatki.png) <br/> Notatki do wypożyczenia | ![Edycja tablic](docs/screenshots/10-edycja-tablic.png) <br/> Edycja tablic (kod QR bez zmian) |
| ![Inwentaryzacja – skanowanie](docs/screenshots/11-raport.png) <br/> Inwentaryzacja – skanowanie | ![Inwentaryzacja – wynik](docs/screenshots/13-wynik-raportu-2.png) <br/> Inwentaryzacja – wynik porównania |

Prezentacja projektu: [`docs/prezentacja-system-kluczykowy.html`](docs/prezentacja-system-kluczykowy.html) (otwórz lokalnie w przeglądarce).

---

## Czego się nauczyłem

<!-- DO UZUPEŁNIENIA – szkic do własnej edycji: zostaw to, co naprawdę było dla Ciebie nowe, i dopisz konkretne przykłady. -->

- **Współbieżność w bazie danych** – jak dwa równoczesne żądania potrafią zepsuć stan i jak rozwiązuje to optymistyczna blokada (`xmin`) zamiast blokowania wierszy.
- **Transakcje i spójność danych** – dlaczego stan i historia muszą zapisywać się w jednym `SaveChanges()`.
- **Bezpieczeństwo aplikacji webowej** – sekrety poza repozytorium (user-secrets, zmienne środowiskowe), hashowanie haseł, JWT, limit prób logowania, RLS w Supabase.
- **Praca z bazą w chmurze** – Supabase, session pooler vs połączenie bezpośrednie (IPv4/IPv6), SSL, migracje EF Core na nowej bazie.
- **Testy integracyjne** – Testcontainers zamiast bazy w pamięci, testy scenariuszy z prawdziwego użycia.
- **CI/CD** – GitHub Actions, budowanie i testowanie przy każdym pushu.
- **Frontend** – lazy loading, budżety rozmiaru bundla, obsługa kamery w przeglądarce (HTTPS, uprawnienia).
- **Refaktoryzacja istniejącego projektu** – plan naprawy etapami, małe commity, zmiana nazw bez utraty historii Gita.

<!-- DO UZUPEŁNIENIA: co było najtrudniejsze, co zrobiłbyś inaczej, czego nauczyła Cię praca z użytkownikami w firmie. -->

---

## Plany rozwoju

- **Docker + hosting w chmurze** (np. Render) – aplikacja dostępna 24/7 bez włączonego komputera, link do wersji demo w README.
- **Panel kont** – dodawanie i wyłączanie pracowników oraz reset hasła z poziomu panelu administratora.
- **Odświeżanie na żywo przez SignalR** – zamiast cyklicznego odpytywania API.
- Osobne modele `Vehicle` (auto) i `Key` (klucz), logi strukturalne (Serilog), eksport historii do CSV/Excel.

Pełny plan i historia zmian: [`docs/PLAN_NAPRAWY.md`](docs/PLAN_NAPRAWY.md), [`CHANGELOG.md`](CHANGELOG.md).

---

## Gdy coś nie działa

- **Aplikacja nie startuje** – przeczytaj komunikat w oknie: wypisuje, którego ustawienia brakuje i gdzie je uzupełnić.
- **Błąd bazy** – sprawdź host i użytkownika (Supabase → Connect → Session pooler) oraz hasło; możesz ponownie uruchomić `scripts\POLACZ-SUPABASE.bat`.
- **Kamera nie działa** – strona musi być otwarta po **HTTPS**, a przeglądarka mieć zgodę na kamerę.
- **Adres lokalnie** – DEV: https://localhost:4200 (nie port API), EXE: https://localhost:5001.
- **Telefon nie łączy się z EXE** – ta sama sieć Wi-Fi, profil sieci „Prywatna”, zgoda w Zaporze Windows, aktualny adres IP z okna `URUCHOM-APLIKACJE.bat`.

---

## Kontekst i autor

Projekt rozwijany podczas praktyk w **REKORD Systemy Informatyczne** (Bielsko-Biała) jako narzędzie do ewidencji kluczy samochodów służbowych.

**Autor:** Dominik Pochopień – [github.com/DominikPochopien](https://github.com/DominikPochopien)
