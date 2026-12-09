using SystemKluczykowy.Api.Data;
using SystemKluczykowy.Api.Models;
using SystemKluczykowy.Api.Services;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace SystemKluczykowy.Api.Tests.Infrastructure;

// Wspólne dane i skróty dla testów.
public static class TestData
{
    public static CarStore CreateCarStore(AppDbContext db) =>
        new(db, new UserService(db, new PasswordHasher<User>()));

    public static UserService CreateUserService(AppDbContext db) =>
        new(db, new PasswordHasher<User>());

    // Dodaje wolny klucz i zwraca go (z nadanym Id).
    public static Car AddCar(
        TestDatabase database,
        string qrCode = "01AB",
        string keyNumber = "K-O-01",
        string registration = "SB 12345")
    {
        using var db = database.CreateContext();
        var car = new Car
        {
            Brand = "Toyota",
            Model = "Corolla",
            Registration = registration,
            KeyNumber = keyNumber,
            QrCode = qrCode,
            Status = KeyStatus.Free,
        };
        db.Cars.Add(car);
        db.SaveChanges();
        return car;
    }

    public static User AddUser(TestDatabase database, string username, string password, bool isActive = true)
    {
        using var db = database.CreateContext();
        var user = new User
        {
            Username = username,
            DisplayName = username,
            Role = UserRole.Pracownik,
            IsActive = isActive,
        };
        user.PasswordHash = new PasswordHasher<User>().HashPassword(user, password);
        db.Users.Add(user);
        db.SaveChanges();
        return user;
    }

    // Stan klucza prosto z bazy (nowy DbContext – bez cache poprzednich operacji).
    public static Car ReadCar(TestDatabase database, int carId)
    {
        using var db = database.CreateContext();
        return db.Cars.AsNoTracking().Single(c => c.Id == carId);
    }

    // Historia klucza w kolejności zapisu.
    public static List<CarLog> ReadLogs(TestDatabase database, int carId)
    {
        using var db = database.CreateContext();
        return db.CarLogs
            .AsNoTracking()
            .Where(l => l.CarId == carId)
            .OrderBy(l => l.Id)
            .ToList();
    }
}
