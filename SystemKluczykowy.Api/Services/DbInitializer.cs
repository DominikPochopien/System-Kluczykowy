using SystemKluczykowy.Api.Data;
using SystemKluczykowy.Api.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace SystemKluczykowy.Api.Services;

// Start aplikacji: migracje, konta z konfiguracji i (tylko w Development) przykładowe auta.
// Nie modyfikuje istniejących rekordów – kody QR raz nadane nie są tu przeliczane,
// a hasła istniejących kont nie są nadpisywane.
public static class DbInitializer
{
    private const int MinSeedPasswordLength = 8;

    // Konta testowe – tworzone tylko w Development i tylko z hasłem z Seed:TestUsersPassword.
    private static readonly (string Username, string DisplayName)[] TestUsers =
    [
        ("pracownik", "Pracownik"),
        ("dominik", "Dominik"),
        ("michal", "Michał"),
        ("agnieszka", "Agnieszka"),
    ];

    public static void Initialize(
        AppDbContext db,
        IConfiguration configuration,
        IHostEnvironment environment,
        IPasswordHasher<User> hasher,
        ILogger logger)
    {
        db.Database.Migrate();

        SeedAdmin(db, configuration, hasher, logger);

        if (environment.IsDevelopment())
        {
            SeedTestUsers(db, configuration, hasher, logger);
            SeedSampleCars(db);
        }
    }

    // Konto admin tylko na pustej tabeli users i tylko z hasłem z konfiguracji.
    // Brak Seed:AdminPassword = brak konta (żadnych domyślnych haseł).
    private static void SeedAdmin(AppDbContext db, IConfiguration configuration, IPasswordHasher<User> hasher, ILogger logger)
    {
        if (db.Users.Any())
        {
            return;
        }

        var password = configuration["Seed:AdminPassword"];
        if (string.IsNullOrWhiteSpace(password))
        {
            logger.LogWarning(
                "Tabela users jest pusta, a Seed:AdminPassword nie jest ustawione – nie utworzono konta admin. " +
                "Ustaw je (user-secrets lub zmienna środowiskowa Seed__AdminPassword) i uruchom aplikację ponownie.");
            return;
        }

        if (password.Length < MinSeedPasswordLength)
        {
            logger.LogWarning(
                "Seed:AdminPassword ma mniej niż {MinLength} znaków – nie utworzono konta admin.",
                MinSeedPasswordLength);
            return;
        }

        db.Users.Add(CreateUser("admin", "Administrator", UserRole.Admin, password, hasher));
        db.SaveChanges();
        logger.LogInformation("Utworzono konto admin z hasłem z Seed:AdminPassword.");
    }

    // Dodaje brakujące konta testowe (istniejących nie zmienia). Brak Seed:TestUsersPassword = pomijamy.
    private static void SeedTestUsers(AppDbContext db, IConfiguration configuration, IPasswordHasher<User> hasher, ILogger logger)
    {
        var password = configuration["Seed:TestUsersPassword"];
        if (string.IsNullOrWhiteSpace(password))
        {
            return;
        }

        if (password.Length < MinSeedPasswordLength)
        {
            logger.LogWarning(
                "Seed:TestUsersPassword ma mniej niż {MinLength} znaków – pominięto konta testowe.",
                MinSeedPasswordLength);
            return;
        }

        var existing = db.Users.Select(u => u.Username).ToHashSet();
        var missing = TestUsers.Where(t => !existing.Contains(t.Username)).ToList();
        if (missing.Count == 0)
        {
            return;
        }

        foreach (var (username, displayName) in missing)
        {
            db.Users.Add(CreateUser(username, displayName, UserRole.Pracownik, password, hasher));
        }

        db.SaveChanges();
        logger.LogInformation(
            "Utworzono konta testowe: {Usernames}.",
            string.Join(", ", missing.Select(t => t.Username)));
    }

    private static void SeedSampleCars(AppDbContext db)
    {
        if (db.Cars.Any())
        {
            return;
        }

        db.Cars.AddRange(
            new Car { Brand = "Toyota", Model = "Corolla", Registration = "SB 10231", KeyNumber = "K-O-01", QrCode = "0131", Status = KeyStatus.Free },
            new Car { Brand = "Toyota", Model = "Corolla", Registration = "SB 10232", KeyNumber = "K-O-02", QrCode = "0232", Status = KeyStatus.Free },
            new Car { Brand = "Toyota", Model = "Corolla", Registration = "SB 10233", KeyNumber = "K-O-03", QrCode = "0333", Status = KeyStatus.Free },
            new Car { Brand = "Toyota", Model = "Yaris", Registration = "SB 20441", KeyNumber = "K-O-04", QrCode = "0441", Status = KeyStatus.Free },
            new Car { Brand = "Toyota", Model = "Yaris", Registration = "SB 20442", KeyNumber = "K-O-05", QrCode = "0542", Status = KeyStatus.Free },
            new Car { Brand = "BMW", Model = "320d", Registration = "SB 31001", KeyNumber = "K-O-06", QrCode = "0601", Status = KeyStatus.Free },
            new Car { Brand = "BMW", Model = "320d", Registration = "SB 31002", KeyNumber = "K-O-07", QrCode = "0702", Status = KeyStatus.Free },
            new Car { Brand = "Ford", Model = "Focus", Registration = "SB 45110", KeyNumber = "K-O-08", QrCode = "0810", Status = KeyStatus.Free },
            new Car { Brand = "Ford", Model = "Focus", Registration = "SB 45111", KeyNumber = "K-O-09", QrCode = "0911", Status = KeyStatus.Free },
            new Car { Brand = "Ford", Model = "Focus", Registration = "SB 45112", KeyNumber = "K-O-10", QrCode = "1012", Status = KeyStatus.Free }
        );

        db.SaveChanges();
    }

    private static User CreateUser(string username, string displayName, UserRole role, string password, IPasswordHasher<User> hasher)
    {
        var user = new User
        {
            Username = User.NormalizeUsername(username),
            DisplayName = displayName,
            Role = role,
            IsActive = true,
            CreatedAt = DateTime.UtcNow,
        };
        user.PasswordHash = hasher.HashPassword(user, password);
        return user;
    }
}
