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

<img src="docs/screenshots/12-raport.png" width="100%">

### Wynik raportu

<img src="docs/screenshots/12-wynik-raportu.png" width="100%">

### Wynik raportu 2

<img src="docs/screenshots/12-wynik_raportu_2.png" width="100%">

### Historia kluczy

![Historia kluczy](docs/screenshots/09-historia-kluczy.png)

### Dodawanie klucza

![Dodaj nowy klucz](docs/screenshots/04-dodaj-klucz.png)

### Edycja tablic

![Edycja tablic](docs/screenshots/11-edycja-tablic.png)

### Generowanie kodów QR

![Generuj kod QR](docs/screenshots/05-generuj-qr.png)

### Zapisywanie kodów QR

![Zapisywanie kodów QR](docs/screenshots/07-Zapisywanie-kodów-qr.png)

### Notatki

![Notatki](docs/screenshots/10-notatki.png)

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

Ustawienie lokalnie (w folderze `AngularApp1.Server`):

```bash
dotnet user-secrets set "Seed:AdminPassword" "<twoje hasło admina>"
dotnet user-secrets set "Seed:TestUsersPassword" "<wspólne hasło kont testowych>"
```

W produkcji – zmienna środowiskowa `Seed__AdminPassword` (podwójny podkreślnik) tylko na czas pierwszego startu; po utworzeniu konta można ją usunąć.

### Migracje bazy

Schemat bazy tworzy jedna migracja `InitialCreate` (EF Core), uruchamiana automatycznie przy starcie aplikacji. Każdą zmianę schematu robimy wyłącznie przez nową migrację:

```bash
dotnet tool restore                              # raz – instaluje dotnet-ef z dotnet-tools.json
cd AngularApp1.Server
dotnet ef migrations add NazwaZmiany
dotnet ef migrations script -o schemat.sql       # podgląd SQL bez łączenia z bazą
```

---

## Uruchomienie lokalne

### 1. Baza PostgreSQL (Wymagane tylko przy pierwszym uruchomieniu na nowym komputerze)
W pgAdmin utwórz bazę o nazwie `system_kluczykowy`. 
Następnie w plikach `appsettings.json` oraz `appsettings.Development.json` (w projekcie AngularApp1.Server) podmień hasło w connection stringu na hasło do swojego lokalnego użytkownika `postgres`:
`Password=TWOJE_HASLO`

### 2. Start aplikacji

**Opcja A: Visual Studio (Zalecane - 1 kliknięcie)**
Najszybszy i najwygodniejszy sposób:
1. Otwórz rozwiązanie (`AngularApp1.slnx` lub `.sln`) w Visual Studio.
2. Upewnij się, że projekt startowy to `AngularApp1.Server`.
3. Kliknij zielony przycisk **"Play" (profil https)** na górnym pasku lub wciśnij **F5**.
*Visual Studio automatycznie uruchomi zarówno API (backend), jak i serwer Angulara (frontend).*

**Opcja B: Bez Visual Studio (Skrypty .bat)**
Jeśli używasz innego edytora kodu (np. VS Code):
1. Uruchom plik `1-URUCHOM-API.bat`
2. Uruchom plik `2-URUCHOM-FRONT.bat`
3. Otwórz przeglądarkę pod adresem `https://localhost:4200`

*Uwaga: Przy pierwszym starcie API za pomocą Entity Framework samo utworzy tabele w bazie, konta z konfiguracji `Seed:*` (patrz [Konta użytkowników](#konta-użytkowników)), a w środowisku Development – przykładowe auta.*

**Opcja C: Testowanie na telefonie (urządzenia w tej samej sieci)**

Aby sprawdzić aplikację na smartfonie bez konieczności wdrażania jej na serwer:

1. Uruchom aplikację (korzystając z Opcji A lub B).
2. Otwórz konsolę/terminal, w którym działa serwer Angulara.
3. Znajdź w logach adres oznaczony jako **Network** (będzie wyglądał podobnie do `https://192.168.x.x:4200/`). 
   > **Ważne:** Zamiast `x.x` zobaczysz swoje lokalne IP. Ten adres może ulegać zmianom (np. po resecie routera lub zmianie sieci),
   > dlatego **za każdym razem sprawdzaj aktualny adres w terminalu** po uruchomieniu aplikacji.
4. Przepisz ten dokładny adres do przeglądarki na swoim telefonie.

*Wskazówka: Aby to zadziałało, Twój komputer oraz telefon muszą być połączone z tą samą siecią (np. tym samym domowym Wi-Fi).*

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

## Telefon w sieci Wi-Fi

1. Na PC: `ipconfig` → zapisz adres IP
2. Na telefonie (to samo Wi-Fi): `https://TWOJE_IP:4200`
3. Zaakceptuj certyfikat developerski w przeglądarce

---

## Wdrożenie na serwer

Na serwerze **nie** uruchamiaj `npm start` — to tryb developerski.

```bash
cd AngularApp1.Server
dotnet publish -c Release -o ./publish
```

Ustaw połączenie z PostgreSQL w `publish/appsettings.Production.json`, potem:

```bash
cd publish
set ASPNETCORE_ENVIRONMENT=Production
dotnet AngularApp1.Server.dll --urls "http://0.0.0.0:5000"
```

Wejdź na adres API, np. `http://IP_SERWERA:5000/login`.

Bez HTTPS dodaj w produkcji: `"UseHttpsRedirection": false`.

---

## Gdy coś nie działa

- **Błąd bazy** — sprawdź hasło i czy istnieje baza `system_kluczykowy`
- **Logowanie nie działa** — otwórz `/api/cars` (401 = API działa; 404 = zły adres)
- **Strona lokalnie** — zawsze **https://localhost:4200**, nie port API
