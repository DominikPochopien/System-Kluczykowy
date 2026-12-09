namespace SystemKluczykowy.Api;


// Ustawienia JWT z sekcji Authentication (appsettings + user-secrets / zmienne środowiskowe).
public class AuthenticationSettings
{
    public string JwtKey { get; set; } = string.Empty;
    // Ważność tokena w minutach (domyślnie 720 = 12 h).
    public int JwtExpireMinutes { get; set; } = 720;
    public string JwtIssuer { get; set; } = string.Empty;
}
