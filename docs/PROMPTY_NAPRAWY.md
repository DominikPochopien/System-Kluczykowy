# Prompty do naprawy – System Kluczykowy

Gotowe polecenia dla AI (Claude Code w folderze projektu albo czat z dostępem do repo). Każdy etap to osobny prompt. Wyjaśnienia, „dlaczego”, są w [`PLAN_NAPRAWY.md`](PLAN_NAPRAWY.md).

> **Stan:** etapy 0–7b, 9 i 9b są wykonane (status na górze [`PLAN_NAPRAWY.md`](PLAN_NAPRAWY.md)), do zrobienia zostały etap 8 (Docker + hosting) i opcjonalny 10. Prompty zostają jako zapis przebiegu prac; ścieżki są zaktualizowane do nowych nazw projektów (`SystemKluczykowy.Api`, `system-kluczykowy-web`), a skrypty pomocnicze leżą w `scripts/`.

## Jak używać

1. Na początku każdej nowej sesji wklej **Prompt 00 – kontekst**.
2. Potem wklej prompt etapu, który robisz. **Jeden etap na raz.**
3. Po każdym etapie: przeczytaj podsumowanie zmian, uruchom aplikację, kliknij scenariusze z sekcji „Weryfikacja” i dopiero wtedy zatwierdź commit.
4. Jeśli coś pójdzie źle: `git reset --hard HEAD` (cofa niezacommitowane zmiany) albo `git revert <commit>`.
5. Najlepiej uruchamiaj prompty w **Claude Code na swoim komputerze** (terminal lub VS Code, w folderze projektu) – tam AI może uruchomić `dotnet build`, testy, `npm` i Gita. Każdy etap = nowa sesja.

**Zalecany poziom:**

| Etap | Poziom | | Etap | Poziom |
|---|---|---|---|---|
| 0 – porządek | medium | | 5 – frontend | **high** |
| 1 – sekrety | medium | | 6 – testy | medium |
| 2 – kody QR | medium | | 7 – Supabase | medium |
| 3 – logika | **high** | | 7b – `.bat` / `.exe` | medium |
| 4 – użytkownicy, migracje | **high** | | 8 – Docker *(nauka, później)* | **high** |
| | | | 9 – dokumentacja | medium |

---

## Prompt 00 – kontekst (wklej na początku każdej sesji)

```text
Pracujesz w repozytorium „System Kluczykowy” (ASP.NET Core 10 + EF Core/Npgsql + Angular 21, autoryzacja JWT).
Struktura: backend w SystemKluczykowy.Api/, frontend w system-kluczykowy-web/. Plan naprawy jest w docs/PLAN_NAPRAWY.md – przeczytaj go najpierw, zwłaszcza rozdziały 2 (decyzje) i 4 (kolejność etapów).

Zasady pracy:
- Pracuj na gałęzi `naprawa`. Jeśli jej nie ma, utwórz ją od main.
- Rób TYLKO etap, o który proszę. Jeśli zauważysz problem z innego etapu, zapisz go w podsumowaniu, ale go nie naprawiaj.
- Zanim zmienisz plik, przeczytaj go. Nie zgaduj – sprawdzaj w kodzie.
- Nie zapisuj sekretów (haseł, kluczy JWT, connection stringów) w żadnym pliku w repo.
- Po zmianach uruchom: `dotnet build` w SystemKluczykowy.Api oraz `npm run build` w system-kluczykowy-web (jeśli etap dotyczy frontendu). Jeśli coś nie przechodzi – napraw albo opisz dlaczego.
- Komentarze i komunikaty dla użytkownika po polsku, nazwy w kodzie po angielsku.
- Na koniec pokaż: listę zmienionych plików, krótki opis każdej zmiany, wynik buildów, scenariusze do ręcznego sprawdzenia. Przygotuj commit z opisem po polsku, ale NIE pushuj bez mojej zgody.
```

---

## Prompt 0 – porządek w repo

```text
Etap 0 z docs/PLAN_NAPRAWY.md (rozdział 5, „Etap 0”).

1. Upewnij się, że jesteśmy na gałęzi `naprawa`.
2. Usuń z repozytorium (git rm -r): SystemKluczykowy.Api/publish-test/, backend/, src/, SystemKluczykowy.Api/Properties/PublishProfiles/FolderProfile.pubxml.bak, docs/screenshots/desktop.ini, pusty package-lock.json w katalogu głównym (sprawdź, że ma `"packages": {}`).
   Przed usunięciem backend/ i src/ potwierdź grepem, że nic w SystemKluczykowy.Api ani system-kluczykowy-web się do nich nie odwołuje.
3. Dodaj .gitattributes: `* text=auto`, `*.bat text eol=crlf`, binaria (png, ico, jpg) jako binary. Wykonaj `git add --renormalize .` i pokaż, ile plików to dotknęło.
4. Uzupełnij .gitignore o: publish*/, *.bak, desktop.ini, appsettings.*.local.json.
5. Sprawdź, czy `dotnet build` i `npm run build -- --configuration development` dalej przechodzą.
Nie zmieniaj żadnego kodu C# ani TypeScript w tym etapie.
```

**Weryfikacja:** aplikacja startuje jak wcześniej, `git status` czysty po commicie.

---

## Prompt 1 – sekrety i bezpieczeństwo API

```text
Etap 1 z docs/PLAN_NAPRAWY.md.

1. Sekrety:
   - W SystemKluczykowy.Api/appsettings.json, appsettings.Development.json i appsettings.Production.json ustaw puste wartości dla Authentication:JwtKey i ConnectionStrings:DefaultConnection (zostaw strukturę, żeby było widać, jakie klucze istnieją).
   - Dodaj UserSecretsId do .csproj (dotnet user-secrets init).
   - Dodaj appsettings.Example.json z opisem wymaganych kluczy i przykładowymi (fałszywymi) wartościami.
   - Popraw komunikat w Program.cs, który mówi o „appsettings.json”, tak żeby wskazywał na user-secrets / zmienne środowiskowe.
   - Wypisz mi dokładne polecenia `dotnet user-secrets set ...`, które mam wykonać lokalnie (z placeholderami, bez prawdziwych wartości).
2. Zamień JwtExpireDays na JwtExpireMinutes (domyślnie 720) w AuthenticationSettings, JwtService i konfiguracji.
3. Usuń konfigurację CORS (AddCors/UseCors) – frontend i API są pod tym samym adresem (w dev przez proxy Angulara). Sprawdź src/proxy.conf.js, czy to prawda.
4. Forwarded headers: przenieś app.UseForwardedHeaders() na sam początek potoku; ustaw ForwardLimit = 1; zostaw komentarz, że czyszczenie KnownIPNetworks/KnownProxies jest OK tylko za proxy platformy (Render), a na własnym serwerze trzeba wpisać IP proxy.
5. Dodaj rate limiting na POST /api/auth/login: 5 prób na minutę na IP, odpowiedź 429 z JSON { message: "Za dużo prób logowania. Spróbuj za minutę." }.
6. Dodaj app.UseHsts() poza środowiskiem Development. Usuń "UseHttpsRedirection": false z appsettings.Production.json.
7. W CarsController.ReturnById i MarkLost bierz użytkownika wyłącznie z tokena (GetLoginId()); usuń pola LoginId i MarkedBy z CarReturnByIdRequest/CarLostRequest (albo całe klasy, jeśli są puste) i odpowiednio uprość car.service.ts po stronie frontendu.
8. Usuń szablon pogodowy: Controllers/WeatherForecastController.cs, WeatherForecast.cs, SystemKluczykowy.Api.http (albo zastąp go przykładami dla /api/auth/login i /api/cars/registry), '/weatherforecast' z src/proxy.conf.js.
9. Usuń nieużywane polityki "PracownikOrAdmin" i "AdminOnly" oraz plik Authorization/RoleRequirement.cs – ale najpierw potwierdź grepem, że nic ich nie używa.
```

**Weryfikacja:** po ustawieniu user-secrets logowanie działa; 6. błędne logowanie w minucie → komunikat o zbyt wielu próbach; bez user-secrets aplikacja nie startuje i mówi czytelnie, czego brakuje.

---

## Prompt 2 – stabilne kody QR

```text
Etap 2 z docs/PLAN_NAPRAWY.md. Cel: kod QR raz nadany nigdy nie zmienia się automatycznie.

1. SystemKluczykowy.Api/Services/DbInitializer.cs: zostaw w Initialize tylko db.Database.Migrate() i seed przykładowych aut (gdy tabela pusta). Usuń metody AllowSpareKeysForSamePlate, EnsureNoteColumn, EnsureLogNoteColumn, RenameLegacyKeyNames, MigrateLegacyQrCodes, SyncQrRegistrationSuffix i wszystkie helpery/regexy, które po tym nie są używane.
   UWAGA: kolumny Note w cars i car_logs były dodawane surowym SQL. Na obecnej lokalnej bazie już istnieją, więc nic się nie zepsuje. Porządna migracja powstanie w etapie 4 – nie twórz teraz migracji.
2. Frontend, admin.component.ts, saveForm() w trybie edycji: przy zmianie tablic wysyłaj qrCode bez zmian (selected.qrCode), nie przeliczaj go funkcją qrCodeForCar. Jeśli qrCodeForCar przestanie być używana – usuń ją.
3. Backend, CarStore.Update: kod QR zmieniaj tylko, gdy w żądaniu przyszedł niepusty i inny niż obecny, po sprawdzeniu unikalności (to już jest). Dodaj komentarz, że zmiana tablic nie zmienia QR.
4. CarStore.Create: dodaj walidację formatu – KeyNumber musi pasować do ^K-[OZ]-\d{2,}$ (bez względu na wielkość liter), QrCode do ^[A-Za-z0-9-]{3,50}$. Błędny format → komunikat po polsku i 400.
5. W odpowiedzi opisz, jakie scenariusze wcześniej zmieniały kody QR, a jakie teraz już nie.
```

**Weryfikacja:** dodaj klucz → zapisz jego kod QR → zmień tablice → zrestartuj backend → kod QR bez zmian, skan starej etykiety działa.

---

## Prompt 3 – logika operacji na kluczach

```text
Etap 3 z docs/PLAN_NAPRAWY.md (sekcja „Etap 3” – tabela 3.3 i szkice kodu). Decyzja biznesowa: pracownik MOŻE oddać klucz oznaczony jako zagubiony; zwrot cudzego klucza zostaje dozwolony.

Backend (SystemKluczykowy.Api):
1. Współbieżność: dodaj do Car właściwość `[Timestamp] public uint Version { get; set; }` (Npgsql mapuje ją na systemową kolumnę xmin – sprawdź w dokumentacji Npgsql dla EF Core 10, że to wciąż poprawny sposób, i dostosuj, jeśli nie). Nie twórz migracji (xmin nie wymaga kolumny). W kontrolerze obsłuż DbUpdateConcurrencyException → 409 { message: "Ktoś właśnie zmienił ten klucz. Odśwież i spróbuj ponownie." }.
2. Atomowość: w Take, Return, ReturnById, MarkLost, MarkFound, CloseOpenTakeSession zmiana stanu klucza i dodanie wpisów CarLog mają iść w JEDNYM SaveChanges(). Usuń wszystkie bloki catch (PostgresException ...) przy SaveChanges (nigdy się nie wykonują, EF opakowuje wyjątki w DbUpdateException). W GetHistory też usuń – tabela zawsze istnieje.
3. Take: walidacja notatki (max 2000) PRZED jakąkolwiek zmianą, także przed CloseOpenTakeSession.
4. Przejęcie (force): zamiast RETURN z notatką „Automatyczny zwrot przy przejęciu przez …” zapisuj akcję "FORCE_RETURN" (Username = poprzedni posiadacz, Note = kto przejął). GetHistory traktuje FORCE_RETURN jak zamknięcie sesji i zwraca w CarHistoryRecord nowe pole `ClosedByTakeover: bool`.
5. MarkLost na kluczu IN_USE: zamknij otwartą sesję wpisem RETURN z notatką "Oznaczony jako zagubiony", potem LOST. MarkFound: Username = admin z tokena, nie "system".
6. Return zagubionego klucza: dozwolony (także dla pracownika). Jeśli status był LOST – dopisz FOUND (Note: "Odnaleziony przy zwrocie przez {login}") i RETURN, wyczyść LostAt/LostBy. Odrzucaj tylko status FREE.
7. GetHistory: zwracaj też zdarzenia LOST i FOUND jako osobne rekordy (nowe pole `EventType`: "SESSION" | "LOST" | "FOUND"), z zachowaniem dotychczasowego zachowania dla sesji TAKE/RETURN.
8. UpdateNote: aktualizuj notatkę w ostatnim logu TAKE tylko, gdy klucz ma status IN_USE.
9. Update: sprawdzanie kolizji rodzaju klucza (PlateKindExists) wg NOWEGO keyNumber, nie car.KeyNumber.
10. Statusy: wprowadź `enum KeyStatus { Free, InUse, Lost }` zapisywany w bazie jako dotychczasowe stringi "FREE"/"IN_USE"/"LOST" (HasConversion) – żeby dane w bazie się nie zmieniły. Akcje logu jako stałe w klasie `CarLogActions`. Usuń w CarsController.Delete dopasowywanie tekstu "użyciu" – zwracaj kody wynikowe zamiast zgadywania po komunikacie (np. enum wyniku albo osobne metody).
11. Walidacja wejścia: [Required]/[MaxLength] na CarWriteRequest i CarActionRequest zgodnie z AppDbContext (Brand/Model 100, Registration 30, KeyNumber/QrCode 50, Note 2000). Dodaj builder.Services.AddProblemDetails() i app.UseExceptionHandler() tak, żeby nieobsłużony błąd zwracał JSON { message: "Wystąpił błąd serwera." } bez szczegółów w produkcji.
12. Delete: brak rekordu → 404; klucz w użyciu → 409.
13. MaskHolderForEmployee: zamiast modyfikować encję zwracaj DTO; pracownik nie widzi cudzej notatki (Note) ani LostBy/ReturnedBy.

Frontend (system-kluczykowy-web):
14. Dostosuj admin.component.ts do FORCE_RETURN/ClosedByTakeover i EventType: usuń rozpoznawanie po treści notatki (AUTO_TAKEOVER_NOTE_PREFIX) i porównania ze stringiem 'W użyciu'; pokaż w historii wpisy LOST/FOUND.
15. Obsłuż 409 w key-details i admin (czytelny komunikat + odświeżenie danych).
16. Usuń podwójne wywołanie updateNote po takeCar (admin.component.ts, confirmStatusChange).

Na koniec wypisz tabelę: scenariusz → zachowanie przed → zachowanie po.
```

**Weryfikacja:** scenariusze z sekcji „Jak sprawdzić” etapu 3 w planie. Dodatkowo test wyścigu: otwórz ten sam wolny klucz w dwóch przeglądarkach (dwa konta), kliknij „Potwierdź” w obu → jedna operacja się udaje, druga dostaje komunikat o konflikcie.

---

## Prompt 4 – użytkownicy w bazie i czyste migracje

```text
Etap 4 z docs/PLAN_NAPRAWY.md. Kontekst: przenosimy się na nową, pustą bazę w Supabase, więc resetujemy migracje zamiast naprawiać zepsuty snapshot. Lokalna baza zostanie tylko źródłem danych do eksportu.

1. Model użytkownika: encja User (Id, Username – unikalny, zapisywany małymi literami, max 50; DisplayName max 100; PasswordHash; Role jako string "Admin"/"Pracownik"; IsActive; CreatedAt timestamptz). Tabela "users".
2. Usuń UserStore. Dodaj UserService (scoped): ValidateCredentials(username, password) z PasswordHasher<User> (Microsoft.AspNetCore.Identity, jest we frameworku ASP.NET Core), FindByUsername, GetDisplayName (z prostym cache w pamięci na czas żądania, żeby GetHistory nie robił zapytania na każdy wpis). Nieaktywne konto nie może się zalogować.
3. Seed: jeśli tabela users jest pusta i istnieje konfiguracja Seed:AdminPassword – utwórz konto admin. Bez tej konfiguracji nie twórz nic (żadnych domyślnych haseł). Konta testowe (pracownik, dominik, michal, agnieszka) tylko gdy IsDevelopment() i tylko z hasłami z konfiguracji Seed:TestUsersPassword (jeśli brak – pomiń).
4. AppDbContext: zostaw dotychczasowe nazwy tabel i kolumn dla cars i car_logs (łatwe przeniesienie danych). Dodaj: FK car_logs.carid → cars.Id (OnDelete Restrict), indeks car_logs(carid, timestamp), konfigurację users, kolumnę cars.IsDeleted (bool, domyślnie false) z globalnym filtrem zapytań, jeśli w etapie 3 wprowadzono miękkie usuwanie.
5. Usuń cały folder Migrations/ oraz ConfigureWarnings(...PendingModelChangesWarning...) z Program.cs. Utwórz jedną migrację InitialCreate. Pokaż mi wygenerowany SQL (dotnet ef migrations script) do przejrzenia.
6. DbInitializer: Migrate() + seed użytkowników + seed przykładowych aut tylko w Development.
7. Nie uruchamiaj migracji na żadnej bazie – zrobimy to w etapie 7.
8. Zaktualizuj README: usuń tabelę „Konta testowe” z hasłami, opisz zmienne Seed:AdminPassword i Seed:TestUsersPassword.
```

**Weryfikacja:** zrobisz ją w etapie 7 na bazie `kluczyki-dev`. Teraz tylko: `dotnet build` przechodzi, SQL migracji wygląda sensownie (tabele cars, car_logs, users, klucz obcy, indeksy).

---

## Prompt 5 – frontend

```text
Etap 5 z docs/PLAN_NAPRAWY.md (sekcje 5.1–5.4), katalog system-kluczykowy-web.

1. Build produkcyjny musi przechodzić (`npm run build`, konfiguracja production). Dziś pada na budżetach: bundle startowy 1,05 MB > 1 MB oraz admin.component.scss 40,86 kB > 16 kB.
   - Zamień trasy /admin, /inventory, /scanner, /key/:code na lazy loading (komponenty standalone + loadComponent). Moduł AppModule możesz zostawić dla App albo przejść całkowicie na bootstrapApplication – wybierz prostsze i opisz.
   - Podziel AdminComponent na mniejsze komponenty (np. registry-table, key-form, qr-panel, history-panel, note-panel, confirm-dialog) z własnymi stylami. Wspólne style przenieś do plików partial SCSS. Zachowaj wygląd 1:1 – porównaj ze zrzutami w docs/screenshots.
   - Nie podnoś budżetów w angular.json, chyba że po podziale nadal brakuje kilku kB – wtedy opisz dlaczego.
2. Fonty: zamień link do Google Fonts w src/index.html na paczkę @fontsource/manrope (wagi 500–800) importowaną w styles.scss.
3. Sesja: w auth.interceptor.ts obsłuż 401 (poza /api/auth/login): wyloguj, przejdź do /login z returnUrl i pokaż komunikat „Sesja wygasła – zaloguj się ponownie”. W AuthService.isAuthenticated() sprawdzaj pole exp z tokena (dekodowanie base64url, bez dodatkowych bibliotek). W panelu admina odświeżanie w tle nie może ukrywać 401.
4. guestGuard: użyj parametru route funkcji CanActivateFn zamiast inject(ActivatedRoute).
5. Adres w kodzie QR: dodaj src/environments/environment.ts i environment.development.ts z polem publicBaseUrl (w dev: window.location.origin jako fallback, w prod: placeholder do uzupełnienia, np. 'https://TWOJA-USLUGA.onrender.com'), skonfiguruj fileReplacements w angular.json i użyj tego w generowaniu QR zamiast window.location.origin.
6. Dodanie pary kluczy O+Z: zamiast forkJoin dwóch POST dodaj w backendzie POST /api/cars/pair (CarsController + CarStore, jedna transakcja, ta sama walidacja co Create) i użyj go we froncie.
7. Wydziel wspólny QrCameraService (start/stop kamery, wybór kamery, normalizeCode, komunikaty błędów) i użyj go w scanner.component.ts oraz inventory.component.ts. Zadbaj, żeby wyjście z ekranu w trakcie uruchamiania kamery na pewno ją zatrzymało.
8. Komunikaty: usuń instrukcje dla programisty z login.component.ts i key-details.component.ts (dotnet publish, dotnet run) – użytkownik ma dostać „Brak połączenia z serwerem. Spróbuj za chwilę.”. Popraw „Potwierdzenie zebrania klucza” → „Potwierdzenie zabrania klucza”, „Nie udało się pobrać auta.” → „Nie udało się zabrać klucza.”.
9. index.html: usuń maximum-scale=1 i user-scalable=no.
10. ZIP z etykietami: URL.revokeObjectURL wywołuj z opóźnieniem (setTimeout), żeby nie przerywać pobierania.
11. Paczki: `ng update @angular/core @angular/cli` do najnowszej 21.x (min. 21.2.28), potem `npm audit fix` (bez --force). Usuń jest-editor-support z dependencies; run-script-os przenieś do devDependencies z konkretną wersją. Pokaż wynik `npm audit` przed i po.
12. system-kluczykowy-web.esproj: JavaScriptTestFramework ustaw zgodnie z faktycznym frameworkiem testów (Vitest) albo usuń tę właściwość, jeśli VS jej nie wspiera.
```

**Weryfikacja:** `npm run build` bez błędów; logowanie, skan, panel admina wyglądają jak wcześniej; po ręcznym usunięciu tokena z localStorage/sessionStorage i odświeżeniu → przejście do logowania.

---

## Prompt 6 – testy i CI

```text
Etap 6 z docs/PLAN_NAPRAWY.md.

1. Backend: utwórz projekt testów xUnit (np. SystemKluczykowy.Api.Tests obok SystemKluczykowy.Api, dodaj do SystemKluczykowy.slnx). Testy CarStore na prawdziwym PostgreSQL przez Testcontainers (paczka Testcontainers.PostgreSql) – każdy test na świeżej bazie po Migrate().
   Scenariusze minimum:
   - Take na wolnym kluczu → IN_USE + log TAKE
   - Take na kluczu IN_USE bez force → błąd; z force → FORCE_RETURN + TAKE
   - Take z notatką 2001 znaków przy force → nic się nie zapisuje (ani log, ani zmiana stanu)
   - Return → FREE + RETURN
   - MarkLost na IN_USE → sesja zamknięta w historii
   - Return zagubionego przez pracownika → FOUND + RETURN, LostAt/LostBy wyczyszczone
   - Dwa równoległe Take tego samego klucza (dwa DbContexty) → dokładnie jeden sukces, drugi DbUpdateConcurrencyException
   - Zmiana tablic (Update) nie zmienia QrCode
   - Logowanie: dobre hasło, złe hasło, nieaktywne konto
2. Frontend: napraw src/app/app.spec.ts (dziś się nie kompiluje – to szablonowy test pogodowy; zastąp go testem tworzenia komponentu). Dodaj testy: authGuard/adminGuard/guestGuard, auth.interceptor (dodaje nagłówek, 401 → logout), AuthService.isAuthenticated z wygasłym tokenem, generowanie kodów QR (nextKeySlot/buildQrCode – jeśli po etapie 5 są w osobnym serwisie, testuj serwis).
3. CI: .github/workflows/ci.yml uruchamiany na push i pull_request: setup .NET 10 i Node 22, dotnet build + dotnet test (Testcontainers działa na ubuntu-latest), npm ci, npm run build, npm test -- --watch=false, npm audit --audit-level=high (ten krok może na razie mieć continue-on-error: true – opisz).
4. Dodaj badge CI do README.
```

**Weryfikacja:** zielony build w zakładce Actions na GitHubie po pushu gałęzi.

---

## Prompt 7 – Supabase (dev + prod) i przeniesienie danych

> Ten etap robisz częściowo sam w przeglądarce (zakładanie projektów). AI pomaga z konfiguracją i skryptami. **Nie wklejaj haseł do czatu** – AI ma używać placeholderów, a prawdziwe wartości wpiszesz sam.

**Najpierw ręcznie (rozdział 6.1 planu):**
1. Załóż projekty `kluczyki-dev` i `kluczyki-prod`, region **Central EU (Frankfurt)**.
2. Jeśli kreator pozwala – wyłącz Data API / automatyczne wystawianie tabel z `public`.
3. Skopiuj z **Connect → Session pooler** host i nazwę użytkownika (bez hasła) – podasz je w prompcie.

> Po etapie 9: baza powstała od zera, więc skrypty z punktu 4 (`export_local.ps1`, `import_supabase.ps1`) zostały usunięte (są w historii Gita). Połączenie trybu DEV z Supabase ustawia dziś `scripts\POLACZ-SUPABASE.bat`.

```text
Etap 7 z docs/PLAN_NAPRAWY.md (rozdział 6). Mam projekty Supabase kluczyki-dev i kluczyki-prod. Host session poolera: <WKLEJ HOST>, użytkownik: <WKLEJ postgres.REF>. Hasło ustawię sam – używaj placeholdera <HASLO>.

1. Przygotuj connection string w formacie Npgsql dla session poolera (port 5432, SSL Mode=Require, Maximum Pool Size=10) i wypisz mi polecenie `dotnet user-secrets set "ConnectionStrings:DefaultConnection" "..."` z placeholderem hasła.
2. Sprawdź w aktualnej dokumentacji Supabase i Npgsql, czy dla session poolera potrzebne są dodatkowe parametry (np. dotyczące poolingu albo prepared statements) i dodaj je, jeśli tak – z krótkim uzasadnieniem.
3. Przygotuj plik docs/supabase/01_security.sql: włączenie RLS (bez polityk) na cars, car_logs, users, "__EFMigrationsHistory" oraz revoke all on all tables in schema public from anon, authenticated. Dodaj komentarz, dlaczego to robimy i że backend łączy się jako właściciel tabel.
4. Przygotuj skrypty przeniesienia danych z lokalnej bazy (system_kluczykowy na localhost) do Supabase:
   - docs/supabase/export_local.ps1 (PowerShell, Windows) – \copy tabel cars i car_logs do CSV z jawną listą kolumn odczytaną z modelu AppDbContext po etapie 4,
   - docs/supabase/import_supabase.ps1 – \copy z CSV do Supabase w tej samej kolejności kolumn, potem setval dla sekwencji identity (cars."Id", car_logs.id), na końcu zapytania kontrolne (liczba wierszy w obu bazach).
   Hasła mają być pobierane interaktywnie (Read-Host -AsSecureString albo zmienna PGPASSWORD ustawiana przez użytkownika), nigdy wpisane w skrypt.
   Uwzględnij, że po etapie 3/4 mogą istnieć nowe kolumny (IsDeleted, nowe akcje logu) – mapowanie starych danych opisz w komentarzach. Stare wpisy RETURN z notatką „Automatyczny zwrot przy przejęciu przez …” przemapuj w imporcie na akcję FORCE_RETURN.
5. Przygotuj krótką instrukcję krok po kroku (docs/supabase/README.md): kolejność – migracja na dev (dotnet ef database update), 01_security.sql, test aplikacji na dev, potem to samo na prod + import danych, sprawdzenie w Security Advisor.
6. Dodaj do Program.cs endpoint GET /health (bez autoryzacji), który zwraca 200 "ok", gdy db.Database.CanConnectAsync() się powiedzie, inaczej 503.
Nie uruchamiaj niczego na bazach – tylko przygotuj pliki i instrukcje.
```

**Weryfikacja (ręcznie):**
- `dotnet ef database update` na dev → w Supabase widać tabele,
- `01_security.sql` uruchomiony → Security Advisor bez ostrzeżeń RLS,
- aplikacja lokalnie (`dotnet run` + `npm start`) działa na bazie dev, bez lokalnego PostgreSQL,
- `/health` zwraca `ok`.

---

## Prompt 7b – uruchamianie jednym kliknięciem (`.bat` i `.exe`)

> Wymaga ukończonego etapu 5 (produkcyjny build Angulara musi przechodzić) i etapu 7 (baza w Supabase).

```text
Etap 7b z docs/PLAN_NAPRAWY.md. Cel: aplikację uruchamia się jednym kliknięciem, bez Dockera. Dwa tryby: programowanie (.bat) i gotowa aplikacja (.exe z dotnet publish).

1. URUCHOM-DEV.bat w katalogu głównym: otwiera dwa okna – API (`dotnet run --launch-profile api` w SystemKluczykowy.Api) i frontend (`npm start` w system-kluczykowy-web; jeśli brak node_modules, najpierw `npm ci`), czeka, aż frontend odpowie (pętla z curl albo powershell Invoke-WebRequest, max ~60 s), potem otwiera https://localhost:4200. Usuń 1-URUCHOM-API.bat i 2-URUCHOM-FRONT.bat.
2. ZBUDUJ-EXE.bat w katalogu głównym: `dotnet publish SystemKluczykowy.Api -c Release -r win-x64 --self-contained -o publish`.
   - Sprawdź, czy publish sam buduje Angulara przez system-kluczykowy-web.esproj i czy pliki trafiają do publish\wwwroot. Jeśli nie – skrypt ma wykonać `npm ci` i `npm run build` w system-kluczykowy-web i skopiować dist\...\browser do publish\wwwroot (sprawdź dokładną ścieżkę).
   - Na końcu skrypt sprawdza, że istnieją publish\SystemKluczykowy.Api.exe i publish\wwwroot\index.html, i wypisuje „Gotowe”.
   - Skrypt NIE nadpisuje istniejącego publish\appsettings.Production.json (lokalna konfiguracja użytkownika) ani publish\cert.pfx. Jeśli trzeba, publikuj do folderu tymczasowego i kopiuj z pominięciem tych plików.
3. Konfiguracja produkcyjna:
   - W repo: SystemKluczykowy.Api/appsettings.Production.example.json z kluczami ConnectionStrings:DefaultConnection, Authentication:JwtKey, Seed:AdminPassword (opcjonalnie), App:PublicUrls oraz sekcją Kestrel:Endpoints – HTTP na http://localhost:5000 i HTTPS na https://0.0.0.0:5001 z certyfikatem z pliku (Path: cert.pfx, Password: placeholder). Wszystko z fałszywymi wartościami i komentarzami w README (JSON nie ma komentarzy).
   - appsettings.Production.json z prawdziwymi wartościami ma być tylko lokalnie obok .exe – upewnij się, że .gitignore to obejmuje (publish*/ z etapu 0) i że plik appsettings.Production.json w SystemKluczykowy.Api nie zawiera sekretów.
   - Brak connection stringa lub klucza JWT → aplikacja kończy się czytelnym komunikatem po polsku: którego klucza brakuje i w którym pliku go uzupełnić.
4. Certyfikat dla telefonów w sieci Wi-Fi: skrypt UTWORZ-CERTYFIKAT.bat (dziś w scripts\), który wykonuje `dotnet dev-certs https -ep publish\cert.pfx -p <hasło podane przez użytkownika>` (hasło pobierane interaktywnie, nie zapisane w skrypcie) i przypomina, żeby to samo hasło wpisać w appsettings.Production.json.
   Uwaga: na komputerze bez SDK .NET `dotnet dev-certs` nie zadziała – certyfikat tworzymy na komputerze deweloperskim i kopiujemy razem z folderem publish. Opisz to.
5. publish\URUCHOM-APLIKACJE.bat (kopiowany przez ZBUDUJ-EXE.bat): uruchamia SystemKluczykowy.Api.exe, wypisuje adresy https://localhost:5001 oraz https://<IPv4 komputera w sieci lokalnej>:5001 (odczytane automatycznie, np. przez PowerShell Get-NetIPAddress z pominięciem adresów 127.* i 169.254.*), i otwiera przeglądarkę na localhost.
6. Upewnij się, że w Production działa UseHttpsRedirection i HSTS, a forwarded headers nie przeszkadzają przy uruchomieniu bez proxy.
7. README: nowa sekcja „Uruchamianie” z dwoma trybami (DEV i EXE), krokami pierwszej konfiguracji (Supabase, appsettings.Production.json, certyfikat, zapora Windows – zezwolić w sieci prywatnej), oraz uwagą, że aplikacja działa tylko gdy komputer jest włączony, a praca 24/7 to etap 8 (Docker + hosting).
8. Przypomnij w podsumowaniu, że publicBaseUrl w environment (prod) trzeba ustawić na adres używany przez telefony przed wydrukiem etykiet QR.
Przetestuj ZBUDUJ-EXE.bat, jeśli możesz, i pokaż strukturę folderu publish (bez zawartości plików z sekretami).
```

**Weryfikacja (ręcznie):**
- `URUCHOM-DEV.bat` → po chwili otwiera się strona logowania,
- `ZBUDUJ-EXE.bat` → folder `publish` z `.exe` i `wwwroot`,
- uzupełniony `appsettings.Production.json` + `cert.pfx` → `URUCHOM-APLIKACJE.bat` → logowanie na `https://localhost:5001`,
- telefon w tej samej sieci Wi-Fi: wejście na wypisany adres IP, akceptacja certyfikatu, skan kodu kamerą,
- skopiowanie folderu `publish` na inny komputer bez .NET → nadal działa.

---

## Prompt 8 – Docker i hosting (Render) – krok nauki, później

> Rób go, gdy etapy 0–7b działają. Przy tym etapie poproś AI, żeby **tłumaczyło każdą linijkę Dockerfile** – to ma być nauka, nie tylko efekt. Możesz dopisać na końcu promptu: „Wyjaśniaj mi po kolei, co robi każda instrukcja w Dockerfile i dlaczego.”

```text
Etap 8 z docs/PLAN_NAPRAWY.md (rozdział 7). Hosting: Render, Web Service z Dockerem, plan free.

1. Dockerfile w katalogu głównym (multi-stage): node:22 buduje Angulara (npm ci, npm run build), sdk:10.0 robi dotnet publish backendu, aspnet:10.0 uruchamia. Wynik builda Angulara (sprawdź dokładną ścieżkę dist/.../browser) skopiuj do wwwroot opublikowanej aplikacji.
2. W SystemKluczykowy.Api.csproj uwarunkuj ProjectReference do system-kluczykowy-web.esproj (np. Condition="'$(SkipSpaBuild)' != 'true'") i przekazuj -p:SkipSpaBuild=true w Dockerfile. Upewnij się, że uruchamianie z Visual Studio (profil https ze SpaProxy) dalej działa – opisz, jak to sprawdziłeś.
3. Wyłącz w kontenerze target KillLockedServerProcess (już ma warunek Windows_NT – potwierdź).
4. .dockerignore: bin, obj, node_modules, .angular, dist, .vs, .git, docs/screenshots.
5. Sprawdź w aktualnej dokumentacji Render, na jakim porcie platforma oczekuje usługi Docker i jak przekazuje go do kontenera, i skonfiguruj ASP.NET (ASPNETCORE_HTTP_PORTS albo ENV w Dockerfile) zgodnie z tym.
6. render.yaml (Blueprint): usługa web, runtime docker, plan free, healthCheckPath /health, lista zmiennych środowiskowych z sync: false (ConnectionStrings__DefaultConnection, Authentication__JwtKey, Seed__AdminPassword, ASPNETCORE_ENVIRONMENT=Production).
7. Upewnij się, że w Production działa: UseForwardedHeaders (pierwszy), UseHsts, UseHttpsRedirection – i że za proxy Rendera nie powstaje pętla przekierowań (X-Forwarded-Proto).
8. environment.ts (prod): publicBaseUrl ustaw na placeholder i opisz, gdzie wpisać docelowy adres przed wydrukiem etykiet.
9. Instrukcja w README, sekcja „Wdrożenie”: jak podłączyć repo w Render, jakie zmienne ustawić, jak wygenerować nowy JwtKey, jak skonfigurować darmowy pinger (np. cron-job.org) na /health co 10–14 minut w godzinach pracy i dlaczego (Render usypia po 15 min, Supabase free po tygodniu bez aktywności).
10. Jeśli masz możliwość – zbuduj obraz lokalnie (docker build) i uruchom z connection stringiem do bazy dev, sprawdź /health i logowanie.
```

**Weryfikacja (ręcznie, po wdrożeniu):**
- `https://<usluga>.onrender.com/health` → `ok`,
- logowanie, zabranie i oddanie klucza **z telefonu przez kamerę**,
- dopiero potem: wpisz docelowy `publicBaseUrl`, wdroż ponownie, wygeneruj ZIP etykiet, wydrukuj.

---

## Prompt 9 – dokumentacja i nazewnictwo

```text
Etap 9 z docs/PLAN_NAPRAWY.md.

1. README.md – przepisz zgodnie z aktualnym stanem: opis, stack, architektura (Supabase + Render), uruchomienie lokalne (user-secrets, baza dev w Supabase, bez lokalnego PostgreSQL), wdrożenie, zmienne środowiskowe (tabela), format kodów QR (kod nie zmienia się po zmianie tablic), rozwiązywanie problemów. Bez haseł i bez tabeli kont testowych. Zachowaj sekcję zrzutów ekranu.
2. STRUKTURA_PROJEKTU.md – popraw link do repo na https://github.com/DominikPochopien/System-Kluczykowy, zaktualizuj opisy plików (JwtService tylko generuje tokeny; DbInitializer = migracje + seed; UserService; nowe komponenty frontu; testy; Dockerfile; docs/supabase).
3. CHANGELOG.md w katalogu głównym w formacie Keep a Changelog, wersja 1.0.0 z listą zmian z etapów 0–8. Usuń szablonowe SystemKluczykowy.Api/CHANGELOG.md i system-kluczykowy-web/CHANGELOG.md.
4. docs/screenshots: ujednolić nazwy (numeracja bez luk, same myślniki, bez polskich znaków) i zaktualizować odwołania w README.
5. NIE zmieniaj nazw projektów (AngularApp1.*) w tym kroku – przygotuj tylko listę wszystkich miejsc, które trzeba by zmienić przy rename (csproj, slnx, namespace, esproj, angular.json, package.json, Dockerfile, render.yaml, bat-y, README), żebym zdecydował osobno.
```

---

## Prompt 9b (opcjonalny) – zmiana nazw projektów ✅ wykonany

> Dawne nazwy `AngularApp1.*` / `angularapp1.client` występują poniżej celowo – opisują, z czego na co zmieniano nazwy.

```text
Na podstawie listy z etapu 9 zmień nazwy: AngularApp1.Server → SystemKluczykowy.Api (folder, csproj, namespace, nazwa DLL), angularapp1.client → system-kluczykowy-web (folder, esproj, package.json name, angular.json project name, ścieżka dist), AngularApp1.slnx → SystemKluczykowy.slnx. Zaktualizuj Dockerfile, render.yaml, .bat, README, STRUKTURA_PROJEKTU.md, CI. Klucze w localStorage z prefiksem "klucz-zapas." zmień na "system-kluczykowy." z jednorazowym przeniesieniem starych wartości (żeby użytkownicy nie stracili zapamiętanego loginu i motywu).
Zrób to jednym commitem, uruchom wszystkie buildy i testy, pokaż wynik.
```

---

## Prompt kontrolny – po każdym etapie (opcjonalnie, w nowej sesji)

```text
Jesteś recenzentem. Przeczytaj docs/PLAN_NAPRAWY.md i diff ostatniego commita na gałęzi naprawa (git show HEAD albo git diff main...naprawa dla całości).
Sprawdź:
1. Czy zrobiono wszystko z danego etapu i nic spoza niego.
2. Czy nie ma sekretów w plikach.
3. Czy nie ma nowych błędów: null reference, brak obsługi błędów, zmiany zachowania niezapowiedziane w planie.
4. Czy buildy i testy przechodzą (uruchom je).
Każdy problem zgłoś z plikiem i linią oraz tym, jak go odtworzyć. Nie zmieniaj kodu.
```
