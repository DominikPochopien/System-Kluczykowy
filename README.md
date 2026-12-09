# System kluczykowy - REKORD

[![CI](https://github.com/DominikPochopien/System-Kluczykowy/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/DominikPochopien/System-Kluczykowy/actions/workflows/ci.yml)

Aplikacja do ewidencji kluczy samochodowych firmy **REKORD Systemy Informatyczne** (Bielsko-Biała).

Umożliwia zabieranie i oddawanie kluczy (skan QR lub wpis ręczny), śledzenie statusu floty oraz kompleksowe zarządzanie rejestrami przez administratora. 
System pozwala dodatkowo na dodawanie notatek do wypożyczeń, oznaczanie kluczy jako zagubione lub odnalezione, 
a także dodawanie nowych kluczy, edycję tablic rejestracyjnych oraz generowanie kodów QR.

**Stack:** Angular (TypeScript, SCSS, HTML) • ASP.NET Core (C#) • PostgreSQL

---

## Podgląd

### Logowanie

![Logowanie](docs/screenshots/01-logowanie.png)

### Panel administratora

![Panel administratora - tryb ciemny](docs/screenshots/02-panel-admin-ciemny.png)

![Panel administratora - tryb jasny](docs/screenshots/03-panel-admin-jasny.png)

### Raport

<img src="docs/screenshots/11-raport.png" width="100%">

### Wynik raportu

<img src="docs/screenshots/12-wynik-raportu.png" width="100%">

### Wynik raportu 2

<img src="docs/screenshots/13-wynik-raportu-2.png" width="100%">

### Historia kluczy

![Historia kluczy](docs/screenshots/08-historia-kluczy.png)

### Dodawanie klucza

![Dodaj nowy klucz](docs/screenshots/04-dodaj-klucz.png)

### Edycja tablic

![Edycja tablic](docs/screenshots/10-edycja-tablic.png)

### Generowanie kodów QR

![Generuj kod QR](docs/screenshots/05-generuj-qr.png)

### Zapisywanie kodów QR

![Zapisywanie kodów QR](docs/screenshots/07-zapisywanie-kodow-qr.png)

### Notatki

![Notatki](docs/screenshots/09-notatki.png)

### Skaner (pracownik)

![Skaner QR](docs/screenshots/06-skaner-qr.png)





---

## Funkcje

- **Role:** Admin (`/admin`) i Pracownik (`/panel`)
- **Statusy kluczy:** Wolne · W użyciu · Zagubione
- **Rodzaje kluczy:** oryginalny, zapasowy albo oba naraz
- **Kody QR:** etykiety do druku (pojedynczo lub ZIP dla całej floty)
- **Historia:** kto zabrał / zwrócił klucz (ostatnie 30 dni)
- **Filtry:** marka oraz rodzaj klucza (oryginalny / zapasowy)
- **Motyw:** jasny i ciemny

---

## Konta użytkowników

Konta są w tabeli `users` w bazie, hasła zapisywane jako hash (PBKDF2, `PasswordHasher`). W repozytorium nie ma żadnych haseł. Pierwsze konta tworzy aplikacja przy starcie na podstawie konfiguracji:

| Zmienna | Kiedy działa | Co robi |
| :--- | :--- | :--- |
| `Seed:AdminPassword` | tabela `users` jest pusta (każde środowisko) | tworzy konto `admin` (rola Admin) z tym hasłem |
| `Seed:TestUsersPassword` | tylko środowisko Development | tworzy brakujące konta testowe `pracownik`, `dominik`, `michal`, `agnieszka` (rola Pracownik), wszystkie z tym hasłem |

- Brak zmiennej = konto nie powstaje (nie ma domyślnych haseł). Hasło musi mieć min. 8 znaków.
- Seed nie zmienia istniejących kont – zmiana `Seed:AdminPassword` później nie zmienia hasła admina.
- Wyłączone konto (`IsActive = false`) nie może się zalogować, a jego historia zostaje.

Ustawienie lokalnie (w folderze `SystemKluczykowy.Api`):

```bash
dotnet user-secrets set "Seed:AdminPassword" "<twoje hasło admina>"
dotnet user-secrets set "Seed:TestUsersPassword" "<wspólne hasło kont testowych>"
```

W produkcji – `Seed:AdminPassword` w `publish\appsettings.Production.json` (patrz [Uruchamianie](#uruchamianie)) albo zmienna środowiskowa `Seed__AdminPassword` (podwójny podkreślnik), tylko na czas pierwszego startu; po utworzeniu konta można ją usunąć.

### Migracje bazy

Schemat bazy tworzy jedna migracja `InitialCreate` (EF Core), uruchamiana automatycznie przy starcie aplikacji. Każdą zmianę schematu robimy wyłącznie przez nową migrację:

```bash
dotnet tool restore                              # raz – instaluje dotnet-ef z dotnet-tools.json
cd SystemKluczykowy.Api
dotnet ef migrations add NazwaZmiany
dotnet ef migrations script -o schemat.sql       # podgląd SQL bez łączenia z bazą
```

---

## Uruchamianie

Dwa tryby, oba bez Dockera:

| Tryb | Plik | Kiedy | Co musi być zainstalowane |
| :--- | :--- | :--- | :--- |
| **Programowanie (DEV)** | `URUCHOM-DEV.bat` | gdy zmieniasz kod | .NET SDK 10, Node.js LTS |
| **Gotowa aplikacja (EXE)** | `ZBUDUJ-EXE.bat` → `publish\URUCHOM-APLIKACJE.bat` | pokaz, codzienne używanie | nic – środowisko .NET jest w folderze `publish` |

> **Ważne:** baza jest w chmurze (Supabase), ale sama aplikacja działa na Twoim komputerze. Jest dostępna **tylko wtedy, gdy komputer jest włączony** i okno aplikacji jest otwarte. Praca 24/7 bez Twojego komputera to etap 8 (Docker + hosting, patrz [plan](docs/PLAN_NAPRAWY.md)).

### Tryb DEV – programowanie

1. **Raz:** konfiguracja dev w user-secrets (poza repo), w folderze `SystemKluczykowy.Api`:
   ```bash
   dotnet user-secrets set "ConnectionStrings:DefaultConnection" "<connection string do kluczyki-dev>"
   dotnet user-secrets set "Authentication:JwtKey" "<losowy tekst, min. 32 znaki>"
   dotnet user-secrets set "Seed:AdminPassword" "<hasło admina>"
   ```
   Connection string możesz też ustawić skryptem **`scripts\POLACZ-SUPABASE.bat`** – pyta o host, użytkownika i hasło z Supabase (Connect → Session pooler), zapisuje je w user-secrets i tworzy tabele. Format connection stringa: [`docs/supabase/README.md`](docs/supabase/README.md).
2. Dwuklik **`URUCHOM-DEV.bat`**. Otworzą się dwa okna:
   - **API** – `dotnet run --launch-profile api` (`https://localhost:7181`),
   - **Frontend** – `npm start` (Angular z automatycznym odświeżaniem). Jeśli nie ma `node_modules`, najpierw wykona się `npm ci`.
3. Skrypt czeka, aż frontend zacznie odpowiadać (do 60 s, przy pierwszym `npm ci` do 5 min), i otwiera **https://localhost:4200**.
4. Telefon w tej samej sieci Wi-Fi: adres **Network** z okna Frontend, np. `https://192.168.x.x:4200`. Zaakceptuj ostrzeżenie o certyfikacie.

Zamknięcie okna API albo Frontend zatrzymuje tę część aplikacji. Visual Studio (F5, profil `https`) dalej działa jak wcześniej.

### Tryb EXE – gotowa aplikacja

#### Pierwsza konfiguracja (raz)

**1. Baza w Supabase.** Projekt `kluczyki-prod` (osobny niż dev), connection string z **Connect → Session pooler** zamieniony na format Npgsql – [`docs/supabase/README.md`](docs/supabase/README.md). Tabele utworzą się same przy pierwszym starcie aplikacji.

**2. Budowanie.** Dwuklik **`ZBUDUJ-EXE.bat`** (potrzebne .NET SDK i Node.js – tylko na komputerze, na którym budujesz). Skrypt:
- wykonuje `dotnet publish SystemKluczykowy.Api -c Release -r win-x64 --self-contained` – publish sam buduje Angulara (`ng build`, przez `system-kluczykowy-web.esproj`) i wkłada go do `wwwroot`,
- publikuje do `publish-tmp\` i kopiuje do `publish\` **z pominięciem** `appsettings.Production.json` i `cert.pfx`, więc Twoja lokalna konfiguracja nigdy nie zostanie nadpisana,
- kopiuje `URUCHOM-APLIKACJE.bat` do `publish\`, sprawdza, że jest `SystemKluczykowy.Api.exe` i `wwwroot\index.html`, i wypisuje „Gotowe”.

Folder `publish\` (ok. 120 MB) jest w `.gitignore` i można go skopiować na inny komputer z Windows bez .NET.

**3. Plik `publish\appsettings.Production.json`.** Skopiuj wzór `publish\appsettings.Production.example.json` jako `publish\appsettings.Production.json` i wpisz prawdziwe wartości. Ten plik jest **tylko lokalnie obok .exe**, nie trafia do Gita (plik `appsettings.Production.json` w `SystemKluczykowy.Api` ma puste wartości i nie jest kopiowany do publish).

| Klucz | Wymagany | Co wpisać |
| :--- | :--- | :--- |
| `ConnectionStrings:DefaultConnection` | tak | connection string do `kluczyki-prod` (Session pooler, port 5432, `SSL Mode=Require`) |
| `Authentication:JwtKey` | tak | losowy tekst, min. 32 znaki, **inny niż w dev** – patrz polecenie niżej |
| `Seed:AdminPassword` | opcjonalnie | hasło konta `admin` tworzonego przy pierwszym starcie na pustej bazie; po utworzeniu konta usuń ten klucz |
| `App:PublicBaseUrl` | nie | stały adres w kodach QR, np. `https://192.168.1.50:5001`. Pusty = adres z IP komputera wykrytym automatycznie (punkt 7) |
| `Kestrel:Endpoints:Http:Url` | – | `http://localhost:5000` – tylko ten komputer, przekierowuje na HTTPS |
| `Kestrel:Endpoints:Https:Url` | – | `https://0.0.0.0:5001` – nasłuch w całej sieci lokalnej (telefony) |
| `Kestrel:Endpoints:Https:Certificate:Path` / `Password` | tak | `cert.pfx` (ścieżka względem folderu `publish`) i hasło z kroku 4 |

Klucz JWT wygenerujesz w PowerShellu:
```powershell
$b = New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)
```

Jeśli czegoś brakuje albo została wartość ze wzoru (tekst `PRZYKLADOW...`), aplikacja nie startuje i wypisuje po polsku, który klucz uzupełnić i w którym pliku. Zamiast pliku można użyć zmiennych środowiskowych z podwójnym podkreślnikiem, np. `Authentication__JwtKey`.

**4. Certyfikat HTTPS dla telefonów.** Kamera w przeglądarce działa tylko przez HTTPS. Dwuklik **`scripts\UTWORZ-CERTYFIKAT.bat`** – pyta o hasło (nie zapisuje go nigdzie) i tworzy `publish\cert.pfx` przez `dotnet dev-certs https -ep`. To samo hasło wpisz w `Kestrel:Endpoints:Https:Certificate:Password`.
- `dotnet dev-certs` wymaga .NET SDK – na komputerze bez SDK nie zadziała. Certyfikat tworzysz na komputerze deweloperskim i kopiujesz `cert.pfx` razem z folderem `publish`.
- Certyfikat jest wystawiony na `localhost`, więc telefon pokaże ostrzeżenie – zaakceptuj je raz.
- `cert.pfx` zawiera klucz prywatny: nie wysyłaj go nikomu (`*.pfx` jest w `.gitignore`).

**5. Zapora Windows.** Przy pierwszym starcie Windows zapyta o dostęp dla `SystemKluczykowy.Api` – zaznacz **Sieci prywatne** (nie publiczne). Sieć Wi-Fi musi mieć w Windows profil **Prywatna** (Ustawienia → Sieć i Internet → Wi-Fi → właściwości). Jeśli pominiesz okno: Zabezpieczenia Windows → Zapora → *Zezwalaj aplikacji na dostęp przez zaporę*.

**6. Start.** Dwuklik **`publish\URUCHOM-APLIKACJE.bat`**. Skrypt odczytuje adres IP komputera w sieci lokalnej, wypisuje **https://&lt;IP komputera&gt;:5001** i otwiera go w przeglądarce, gdy aplikacja wystartuje. **Ten sam adres wpisujesz na telefonie** w tej samej sieci Wi-Fi. Gdy nie da się odczytać IP (brak sieci), skrypt otwiera **https://localhost:5001** – działa wtedy tylko na tym komputerze. Przeglądarka na komputerze też pokaże ostrzeżenie o certyfikacie (jest wystawiony na `localhost`) – zaakceptuj je raz. **Zamknięcie okna zatrzymuje aplikację.** Adres IP może się zmienić po restarcie routera – sprawdzaj go w oknie skryptu (docelowo warto ustawić stały adres w routerze).

**7. Kody QR.** Kod na etykiecie zawiera adres strony – zwykły aparat telefonu otwiera właśnie ten adres. Panel „Generuj kod QR” pokazuje, jaki adres trafi do kodów. Ustala się on sam, w tej kolejności:
1. `publicBaseUrl` w `system-kluczykowy-web/src/environments/environment.ts` – jeśli wpisany (wymaga ponownego zbudowania),
2. `App:PublicBaseUrl` w `appsettings.Production.json` (DEV: `dotnet user-secrets set "App:PublicBaseUrl" "..."`) – bez budowania, wystarczy restart,
3. adres panelu admina z `localhost` zamienionym na IP komputera w sieci (wykrywa je serwer) – w DEV `https://<IP>:4200`, w EXE `https://<IP>:5001`. Dzięki temu do testów na telefonie w tym samym Wi-Fi nic nie trzeba ustawiać.

Przed **wydrukiem** etykiet ustaw w routerze stały adres IP komputera i wpisz go w `App:PublicBaseUrl` – inaczej po zmianie IP naklejki przestaną działać. Po zmianie adresu (np. przejście na hosting w etapie 8) etykiety trzeba wydrukować ponownie.

#### Aktualizacja aplikacji

Po zmianach w kodzie zamknij okno aplikacji i uruchom `ZBUDUJ-EXE.bat` jeszcze raz – `appsettings.Production.json` i `cert.pfx` zostaną bez zmian.

---

## Jak korzystać

**Pracownik**

1. Zaloguj się
2. Wybierz **Zabierz** albo **Oddaj**
3. Zeskanuj kod QR od razu za pomocą aparatu w urządzeniu (np. w telefonie) albo wpisz go ręcznie
4. Potwierdź operację

**Administrator**

- przegląda rejestr i statusy floty
- dodaje / edytuje klucze
- generuje etykiety QR (także ZIP dla wszystkich aut)
- oznacza klucze jako zagubione / znalezione
- sprawdza historię wypożyczeń

---

## Format kodu QR

Kod ma postać: **slot + 2 ostatnie litery/cyfry rejestracji**  
Przykład: tablice `SB 895C`, slot `15` → `155C`

Numery wewnętrzne kluczy: `K-O-XX` (oryginalny), `K-Z-XX` (zapasowy).

---

## Gdy coś nie działa

- **Aplikacja nie startuje** — przeczytaj komunikat w oknie: wypisuje, którego klucza brakuje i w którym pliku go uzupełnić
- **Błąd bazy** — sprawdź connection string (host i użytkownik z Supabase → Connect → Session pooler) i hasło
- **Logowanie nie działa** — otwórz `/api/cars` (401 = API działa; 404 = zły adres)
- **Strona lokalnie** — DEV: **https://localhost:4200** (nie port API), EXE: **https://localhost:5001**
- **Telefon nie łączy się z EXE** — ta sama sieć Wi-Fi, profil sieci „Prywatna”, zgoda w Zaporze Windows, aktualny adres IP z okna `URUCHOM-APLIKACJE.bat`
