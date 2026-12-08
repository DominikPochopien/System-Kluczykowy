using AngularApp1.Server.Data;
using AngularApp1.Server.Models;
using Microsoft.EntityFrameworkCore;

namespace AngularApp1.Server.Services;

// Start aplikacji: migracje i seed przykładowych danych.
// Nie modyfikuje istniejących rekordów – kody QR raz nadane nie są tu przeliczane.
public static class DbInitializer
{
    public static void Initialize(AppDbContext db)
    {
        db.Database.Migrate();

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
}
