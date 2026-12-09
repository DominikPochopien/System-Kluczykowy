namespace SystemKluczykowy.Api.Models;

// W bazie zapisywana jako napis "Admin" / "Pracownik" (konwersja w AppDbContext).
public enum UserRole
{
    Admin,
    Pracownik,
}

// Konto użytkownika – tabela "users".
public class User
{
    public const int UsernameMaxLength = 50;
    public const int DisplayNameMaxLength = 100;

    public int Id { get; set; }

    // Login – unikalny, zawsze małymi literami (patrz NormalizeUsername).
    public string Username { get; set; } = string.Empty;

    public string DisplayName { get; set; } = string.Empty;

    // Hash z PasswordHasher<User> (PBKDF2 z solą). Nigdy nie zapisujemy hasła jawnie.
    public string PasswordHash { get; set; } = string.Empty;

    public UserRole Role { get; set; }

    // Wyłączone konto nie może się zalogować, ale jego historia zostaje.
    public bool IsActive { get; set; } = true;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    // Jedno miejsce, które decyduje, jak porównujemy loginy.
    public static string NormalizeUsername(string username) => username.Trim().ToLowerInvariant();
}

public class LoginRequest
{
    public string Username { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
}

public class LoginResponse
{
    public string Token { get; set; } = string.Empty;
    public string Username { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
}
