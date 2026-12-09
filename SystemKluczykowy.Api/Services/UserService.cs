using SystemKluczykowy.Api.Data;
using SystemKluczykowy.Api.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace SystemKluczykowy.Api.Services;

// Konta użytkowników z tabeli "users". Scoped – jedna instancja na żądanie HTTP.
public class UserService
{
    private readonly AppDbContext _db;
    private readonly IPasswordHasher<User> _hasher;

    // Cache login → nazwa wyświetlana, ważny tylko w obrębie jednego żądania
    // (serwis jest scoped). Wczytywany za pierwszym razem jednym zapytaniem.
    private Dictionary<string, string>? _displayNames;

    public UserService(AppDbContext db, IPasswordHasher<User> hasher)
    {
        _db = db;
        _hasher = hasher;
    }

    // Zwraca użytkownika, gdy login i hasło są poprawne, a konto aktywne; w przeciwnym razie null.
    public User? ValidateCredentials(string username, string password)
    {
        var user = FindTrackedByUsername(username);

        if (user is null || !user.IsActive)
        {
            // Liczymy hash także dla nieistniejącego / wyłączonego konta, żeby czas odpowiedzi
            // nie zdradzał, które loginy istnieją.
            _hasher.VerifyHashedPassword(DummyUser, DummyHash.Value, password);
            return null;
        }

        var result = _hasher.VerifyHashedPassword(user, user.PasswordHash, password);
        if (result == PasswordVerificationResult.Failed)
        {
            return null;
        }

        if (result == PasswordVerificationResult.SuccessRehashNeeded)
        {
            // Hash w starszym formacie (np. mniej iteracji) – przeliczamy przy okazji logowania.
            user.PasswordHash = _hasher.HashPassword(user, password);
            _db.SaveChanges();
        }

        return user;
    }

    public User? FindByUsername(string username)
    {
        var normalized = User.NormalizeUsername(username);
        return _db.Users.AsNoTracking().FirstOrDefault(u => u.Username == normalized);
    }

    // Nazwa wyświetlana dla loginu z historii; gdy konta nie ma – sam login.
    public string GetDisplayName(string username)
    {
        _displayNames ??= _db.Users
            .AsNoTracking()
            .ToDictionary(u => u.Username, u => u.DisplayName);

        return _displayNames.TryGetValue(User.NormalizeUsername(username), out var displayName)
            ? displayName
            : username;
    }

    private User? FindTrackedByUsername(string username)
    {
        var normalized = User.NormalizeUsername(username);
        return _db.Users.FirstOrDefault(u => u.Username == normalized);
    }

    private static readonly User DummyUser = new();

    private static readonly Lazy<string> DummyHash =
        new(() => new PasswordHasher<User>().HashPassword(DummyUser, Guid.NewGuid().ToString()));
}
