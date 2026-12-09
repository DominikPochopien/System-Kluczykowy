namespace SystemKluczykowy.Api;

// Sprawdza przed startem, czy jest wymagana konfiguracja (connection string, klucz JWT,
// certyfikat HTTPS z pliku). Zamiast wyjątku ze stack trace aplikacja wypisuje po polsku,
// czego brakuje i gdzie to uzupełnić.
public static class StartupConfigurationCheck
{
    // Fragment wartości z plików-wzorów (appsettings.Example.json, appsettings.Production.example.json).
    // Taka wartość oznacza, że ktoś skopiował wzór i nie wpisał prawdziwej.
    private const string ExamplePlaceholderMarker = "PRZYKLADOW";

    public static IReadOnlyList<string> FindProblems(IConfiguration configuration, IHostEnvironment environment)
    {
        var problems = new List<string>();

        var connectionString = configuration.GetConnectionString("DefaultConnection");
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            problems.Add("ConnectionStrings:DefaultConnection – brak connection stringa do bazy (Supabase / PostgreSQL).");
        }
        else if (IsPlaceholder(connectionString))
        {
            problems.Add("ConnectionStrings:DefaultConnection – zawiera przykładową wartość ze wzoru, wpisz prawdziwy connection string.");
        }

        var jwtKey = configuration["Authentication:JwtKey"];
        if (string.IsNullOrWhiteSpace(jwtKey))
        {
            problems.Add("Authentication:JwtKey – brak klucza JWT (losowy tekst, min. 32 znaki).");
        }
        else if (IsPlaceholder(jwtKey))
        {
            problems.Add("Authentication:JwtKey – zawiera przykładową wartość ze wzoru, wygeneruj własny klucz (min. 32 znaki).");
        }
        else if (jwtKey.Length < 32)
        {
            problems.Add($"Authentication:JwtKey – za krótki ({jwtKey.Length} znaków), wymagane min. 32.");
        }

        // Hasło ze wzoru jest publiczne (w repo) – konto admin nie może z nim powstać.
        var adminPassword = configuration["Seed:AdminPassword"];
        if (adminPassword is not null && IsPlaceholder(adminPassword))
        {
            problems.Add("Seed:AdminPassword – zawiera przykładowe hasło ze wzoru; wpisz własne (min. 8 znaków) albo usuń ten klucz.");
        }

        // Kestrel:Endpoints:<nazwa>:Certificate – certyfikat HTTPS z pliku (np. cert.pfx dla telefonów w sieci Wi-Fi).
        // Kestrel sam rzuciłby wyjątek po angielsku, więc sprawdzamy to wcześniej.
        foreach (var endpoint in configuration.GetSection("Kestrel:Endpoints").GetChildren())
        {
            var certificatePath = endpoint["Certificate:Path"];
            if (string.IsNullOrWhiteSpace(certificatePath))
            {
                continue;
            }

            var fullPath = Path.GetFullPath(certificatePath, environment.ContentRootPath);
            if (!File.Exists(fullPath))
            {
                problems.Add(
                    $"Kestrel:Endpoints:{endpoint.Key}:Certificate:Path – nie ma pliku certyfikatu {fullPath}. " +
                    "Utwórz go skryptem scripts\\UTWORZ-CERTYFIKAT.bat na komputerze z .NET SDK i skopiuj obok .exe.");
            }

            var certificatePassword = endpoint["Certificate:Password"];
            if (certificatePassword is not null && IsPlaceholder(certificatePassword))
            {
                problems.Add(
                    $"Kestrel:Endpoints:{endpoint.Key}:Certificate:Password – zawiera przykładową wartość ze wzoru, " +
                    "wpisz hasło podane w scripts\\UTWORZ-CERTYFIKAT.bat.");
            }
        }

        return problems;
    }

    public static string FormatMessage(IReadOnlyList<string> problems, IHostEnvironment environment)
    {
        var lines = new List<string>
        {
            string.Empty,
            "=== Nie można uruchomić aplikacji – brakuje konfiguracji ===",
            string.Empty,
        };
        lines.AddRange(problems.Select(problem => " - " + problem));
        lines.Add(string.Empty);
        lines.AddRange(WhereToConfigure(environment));
        lines.Add(string.Empty);
        return string.Join(Environment.NewLine, lines);
    }

    // Gdzie uzupełnić konfigurację – zależnie od środowiska.
    public static IEnumerable<string> WhereToConfigure(IHostEnvironment environment)
    {
        if (environment.IsDevelopment())
        {
            yield return "Uzupełnij przez user-secrets (w folderze SystemKluczykowy.Api), np.:";
            yield return "  dotnet user-secrets set \"Authentication:JwtKey\" \"...\"";
            yield return "  dotnet user-secrets set \"ConnectionStrings:DefaultConnection\" \"...\"";
            yield break;
        }

        var productionFile = Path.Combine(environment.ContentRootPath, $"appsettings.{environment.EnvironmentName}.json");
        yield return $"Uzupełnij w pliku: {productionFile}";
        yield return "Wzór pliku: appsettings.Production.example.json (w tym samym folderze), opis kluczy w README.";
        yield return "Albo ustaw zmienne środowiskowe z podwójnym podkreślnikiem, np. Authentication__JwtKey.";
    }

    private static bool IsPlaceholder(string value) =>
        value.Contains(ExamplePlaceholderMarker, StringComparison.OrdinalIgnoreCase);
}
