# Changelog

Wszystkie istotne zmiany w projekcie. Format: [Keep a Changelog](https://keepachangelog.com/pl/1.1.0/),
wersjonowanie: [Semantic Versioning](https://semver.org/lang/pl/).
Szczegóły etapów: [`docs/PLAN_NAPRAWY.md`](docs/PLAN_NAPRAWY.md).

## [Unreleased]

### Planowane
- Docker + hosting w chmurze (etap 8 planu), link do wersji online.
- Panel kont w aplikacji (dodawanie, wyłączanie, reset hasła), odświeżanie na żywo przez SignalR.

## [1.0.0] – 2026-12-09

Pierwsza wersja gotowa do użycia w firmie i do pokazania w portfolio – wynik planu naprawy (etapy 0–9).

### Dodane
- **Konta użytkowników w bazie** (tabela `users`): hasła hashowane PBKDF2, role Admin / Pracownik,
  wyłączanie kont. Konto `admin` i konta testowe (tylko Development) tworzone z konfiguracji
  `Seed:AdminPassword` / `Seed:TestUsersPassword` – bez domyślnych haseł (etap 4).
- **Blokada współbieżności** na kolumnie PostgreSQL `xmin`: dwa równoczesne zabrania tego samego klucza →
  jedno się udaje, drugie dostaje 409 Conflict (etap 3).
- Endpoint `POST /api/cars/pair` – para kluczy oryginał + zapas w jednej transakcji (etap 5).
- Akcja `FORCE_RETURN` w historii przy przejęciu klucza; zdarzenia `LOST` i `FOUND` widoczne w historii (etap 3).
- **Limit prób logowania** – 5 na minutę z jednego IP, odpowiedź 429 (etap 1).
- **Testy backendu** (xUnit v3 + Testcontainers, PostgreSQL 17) i frontendu (Vitest), **CI w GitHub Actions** (etap 6).
- **Supabase** jako baza (dev i prod, region UE): RLS + `revoke` dla ról Data API (`docs/supabase/01_security.sql`),
  endpoint `/health` sprawdzający połączenie z bazą (etap 7).
- **Uruchamianie jednym kliknięciem**: `URUCHOM-DEV.bat` (API + frontend), `ZBUDUJ-EXE.bat` →
  `publish\SystemKluczykowy.Api.exe` (self-contained, bez .NET na komputerze), HTTPS dla telefonów w sieci
  Wi-Fi (`scripts\UTWORZ-CERTYFIKAT.bat`), `URUCHOM-APLIKACJE.bat` z adresem IP komputera (etap 7b).
- Kody QR prowadzą pod adres IP komputera w sieci lokalnej albo pod stały `App:PublicBaseUrl` (etap 7b).
- Czytelny komunikat po polsku przy braku konfiguracji zamiast wyjątku ze stack trace (etap 7b).
- `scripts\POLACZ-SUPABASE.bat` – połączenie trybu DEV z Supabase (user-secrets + migracja) dla dowolnego projektu (etap 9).
- README pod portfolio, aktualna `STRUKTURA_PROJEKTU.md`, ten CHANGELOG (etap 9).

### Zmienione
- **Kody QR nadawane raz i nigdy nieprzeliczane** – start aplikacji ani zmiana tablic nie zmieniają już
  kodów, wydrukowane naklejki zostają ważne; walidacja formatu kodu i numeru klucza (etap 2).
- **Każda operacja na kluczu w jednej transakcji** – stan klucza i historia zapisywane jednym `SaveChanges()` (etap 3).
- Zwrot zgubionego klucza przez pracownika dopisuje do historii `FOUND` + `RETURN`; zgubienie klucza w użyciu
  zamyka sesję w historii (etap 3).
- Walidacja danych wejściowych (`[Required]`, `[MaxLength]`) → 400 zamiast 500; błędy API jako ProblemDetails (etap 3).
- Migracje EF Core od nowa – jedna czysta migracja `InitialCreate` z kluczem obcym i indeksami (etap 4).
- Frontend: lazy loading tras (paczka startowa 349 kB zamiast ponad 1 MB – build produkcyjny znów przechodzi),
  panel admina podzielony na komponenty, font Manrope lokalnie, wspólny `QrCameraService`,
  wygaśnięcie sesji (401 / `exp` tokena) → powrót do logowania z komunikatem (etap 5).
- Angular 21.2, aktualizacje paczek i `npm audit fix` (etap 5).
- Token JWT ważny 12 h zamiast 7 dni; HSTS i przekierowanie na HTTPS poza Development (etap 1).
- **Nazwy projektów** (etap 9): `AngularApp1.Server` → `SystemKluczykowy.Api`,
  `AngularApp1.Server.Tests` → `SystemKluczykowy.Api.Tests`, `angularapp1.client` → `system-kluczykowy-web`,
  solucja `SystemKluczykowy.slnx`. Klucze przeglądarki `klucz-zapas.*` → `system-kluczykowy.*`
  z automatycznym przeniesieniem (bez ponownego logowania).
- Porządek w repozytorium: skrypty pomocnicze w `scripts/`, zrzuty ekranu ponumerowane `01`–`13` (etap 9).

### Usunięte
- Klucz JWT, hasło do bazy i hasła kont z repozytorium (user-secrets / zmienne środowiskowe / lokalny plik obok `.exe`) (etap 1).
- CORS (frontend i API pod jednym adresem) i szablon WeatherForecast dostępny bez logowania (etap 1).
- Przepisywanie kodów QR i numerów kluczy przy każdym starcie (`DbInitializer`) (etap 2).
- Użytkownicy wpisani na sztywno w kod (etap 4).
- Stary build `publish-test/` z sekretami, nieużywane katalogi `backend/` i `src/`, pliki `.bak` (etap 0).
- Szablony Visual Studio (`CHANGELOG.md` w projektach), martwy `karma.conf.js`, nieaktualne ustawienia `.vscode`,
  zdublowana prezentacja, skrypty importu ze starej lokalnej bazy – projekt działa wyłącznie na Supabase (etap 9).

### Bezpieczeństwo
- Nowy, losowy klucz JWT poza repozytorium – stare wartości z historii Gita są bezużyteczne (etap 1).
- `X-Forwarded-*` uwzględniane tylko za zaufanym proxy (`ForwardedHeaders:Enabled`), żeby nie dało się obejść
  limitu logowania (etap 1).
- Pracownik nie widzi notatek do cudzych wypożyczeń; użytkownik operacji zawsze z tokena, nie z treści żądania (etapy 1, 3).
- Row Level Security w Supabase – tabele niedostępne przez publiczne Data API (etap 7).

[Unreleased]: https://github.com/DominikPochopien/System-Kluczykowy/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/DominikPochopien/System-Kluczykowy/releases/tag/v1.0.0
