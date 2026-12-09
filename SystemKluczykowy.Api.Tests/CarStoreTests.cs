using SystemKluczykowy.Api.Models;
using SystemKluczykowy.Api.Services;
using SystemKluczykowy.Api.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using static SystemKluczykowy.Api.Tests.Infrastructure.TestData;

namespace SystemKluczykowy.Api.Tests;

// Operacje na kluczach (CarStore) na prawdziwym PostgreSQL – każdy test na świeżej bazie.
[Collection(PostgresCollection.Name)]
public class CarStoreTests(PostgresFixture postgres)
{
    private const string Qr = "01AB";

    [Fact]
    public async Task Take_FreeKey_SetsInUseAndLogsTake()
    {
        var database = await postgres.CreateDatabaseAsync();
        var car = AddCar(database, Qr);

        using (var db = database.CreateContext())
        {
            var result = CreateCarStore(db).Take(Qr, "jan", note: "Wyjazd do klienta");
            Assert.Null(result.Error);
        }

        var saved = ReadCar(database, car.Id);
        Assert.Equal(KeyStatus.InUse, saved.Status);
        Assert.Equal("jan", saved.HeldBy);
        Assert.NotNull(saved.TakenAt);
        Assert.Equal("Wyjazd do klienta", saved.Note);

        var log = Assert.Single(ReadLogs(database, car.Id));
        Assert.Equal(CarLogActions.Take, log.Action);
        Assert.Equal("jan", log.Username);
        Assert.Equal("Wyjazd do klienta", log.Note);
    }

    [Fact]
    public async Task Take_KeyInUseWithoutForce_ReturnsErrorAndChangesNothing()
    {
        var database = await postgres.CreateDatabaseAsync();
        var car = AddCar(database, Qr);
        TakeAs(database, "jan");

        using (var db = database.CreateContext())
        {
            var result = CreateCarStore(db).Take(Qr, "anna");
            Assert.Equal(StoreError.Invalid, result.Error);
        }

        var saved = ReadCar(database, car.Id);
        Assert.Equal(KeyStatus.InUse, saved.Status);
        Assert.Equal("jan", saved.HeldBy);
        Assert.Single(ReadLogs(database, car.Id));
    }

    [Fact]
    public async Task Take_KeyInUseWithForce_LogsForceReturnAndTake()
    {
        var database = await postgres.CreateDatabaseAsync();
        var car = AddCar(database, Qr);
        TakeAs(database, "jan");

        using (var db = database.CreateContext())
        {
            var result = CreateCarStore(db).Take(Qr, "anna", force: true);
            Assert.Null(result.Error);
        }

        var saved = ReadCar(database, car.Id);
        Assert.Equal(KeyStatus.InUse, saved.Status);
        Assert.Equal("anna", saved.HeldBy);

        var logs = ReadLogs(database, car.Id);
        Assert.Collection(
            logs,
            l => Assert.Equal((CarLogActions.Take, "jan"), (l.Action, l.Username)),
            // Sesja poprzedniego posiadacza zamknięta; w notatce login przejmującego.
            l =>
            {
                Assert.Equal((CarLogActions.ForceReturn, "jan"), (l.Action, l.Username));
                Assert.Equal("anna", l.Note);
            },
            l => Assert.Equal((CarLogActions.Take, "anna"), (l.Action, l.Username)));
    }

    [Fact]
    public async Task Take_ForceWithTooLongNote_SavesNothing()
    {
        var database = await postgres.CreateDatabaseAsync();
        var car = AddCar(database, Qr);
        TakeAs(database, "jan");
        var before = ReadCar(database, car.Id);

        using (var db = database.CreateContext())
        {
            var result = CreateCarStore(db).Take(Qr, "anna", force: true, note: new string('x', 2001));
            Assert.Equal(StoreError.Invalid, result.Error);
        }

        // Ani zamknięcia sesji jana (FORCE_RETURN), ani nowego TAKE, ani zmiany stanu.
        var saved = ReadCar(database, car.Id);
        Assert.Equal(KeyStatus.InUse, saved.Status);
        Assert.Equal("jan", saved.HeldBy);
        Assert.Equal(before.TakenAt, saved.TakenAt);
        Assert.Equal(before.Version, saved.Version);
        var log = Assert.Single(ReadLogs(database, car.Id));
        Assert.Equal(CarLogActions.Take, log.Action);
    }

    [Fact]
    public async Task Return_KeyInUse_SetsFreeAndLogsReturn()
    {
        var database = await postgres.CreateDatabaseAsync();
        var car = AddCar(database, Qr);
        TakeAs(database, "jan");

        using (var db = database.CreateContext())
        {
            var result = CreateCarStore(db).Return(Qr, "jan");
            Assert.Null(result.Error);
        }

        var saved = ReadCar(database, car.Id);
        Assert.Equal(KeyStatus.Free, saved.Status);
        Assert.Null(saved.HeldBy);
        Assert.Null(saved.TakenAt);
        Assert.Equal("jan", saved.ReturnedBy);
        Assert.NotNull(saved.ReturnedAt);

        var logs = ReadLogs(database, car.Id);
        Assert.Equal([CarLogActions.Take, CarLogActions.Return], logs.Select(l => l.Action));
        Assert.Equal("jan", logs[1].Username);
    }

    [Fact]
    public async Task MarkLost_KeyInUse_ClosesSessionInHistory()
    {
        var database = await postgres.CreateDatabaseAsync();
        var car = AddCar(database, Qr);
        TakeAs(database, "jan");

        using (var db = database.CreateContext())
        {
            var result = CreateCarStore(db).MarkLost(car.Id, "admin");
            Assert.Null(result.Error);
        }

        var saved = ReadCar(database, car.Id);
        Assert.Equal(KeyStatus.Lost, saved.Status);
        Assert.Null(saved.HeldBy);
        Assert.Equal("admin", saved.LostBy);
        Assert.NotNull(saved.LostAt);

        Assert.Equal(
            [CarLogActions.Take, CarLogActions.Return, CarLogActions.Lost],
            ReadLogs(database, car.Id).Select(l => l.Action));

        using (var db = database.CreateContext())
        {
            var history = CreateCarStore(db).GetHistory(car.Id);
            // Najnowsze pierwsze: zdarzenie LOST, potem zamknięta sesja jana.
            Assert.Collection(
                history,
                r => Assert.Equal(HistoryEventTypes.Lost, r.EventType),
                r =>
                {
                    Assert.Equal(HistoryEventTypes.Session, r.EventType);
                    Assert.Equal("jan", r.User);
                    Assert.NotNull(r.ReturnedAt);
                    Assert.Equal("Zwrócony", r.Status);
                });
        }
    }

    [Fact]
    public async Task Return_LostKeyByEmployee_LogsFoundAndReturnAndClearsLostFields()
    {
        var database = await postgres.CreateDatabaseAsync();
        var car = AddCar(database, Qr);
        using (var db = database.CreateContext())
        {
            Assert.Null(CreateCarStore(db).MarkLost(car.Id, "admin").Error);
        }

        using (var db = database.CreateContext())
        {
            var result = CreateCarStore(db).Return(Qr, "pracownik");
            Assert.Null(result.Error);
        }

        var saved = ReadCar(database, car.Id);
        Assert.Equal(KeyStatus.Free, saved.Status);
        Assert.Null(saved.LostAt);
        Assert.Null(saved.LostBy);
        Assert.Equal("pracownik", saved.ReturnedBy);

        var logs = ReadLogs(database, car.Id);
        Assert.Equal(
            [CarLogActions.Lost, CarLogActions.Found, CarLogActions.Return],
            logs.Select(l => l.Action));
        Assert.Equal("pracownik", logs[1].Username);
        Assert.Equal("pracownik", logs[2].Username);
    }

    [Fact]
    public async Task Take_TwoConcurrentContexts_ExactlyOneSucceeds()
    {
        var database = await postgres.CreateDatabaseAsync();
        var car = AddCar(database, Qr);

        using var first = database.CreateContext();
        using var second = database.CreateContext();

        // Obie "osoby" otworzyły klucz, zanim którakolwiek go zabrała – obie widzą FREE.
        // CarStore.Take w drugim kontekście użyje tej (już nieaktualnej) encji.
        Assert.Equal(KeyStatus.Free, first.Cars.Single(c => c.Id == car.Id).Status);
        Assert.Equal(KeyStatus.Free, second.Cars.Single(c => c.Id == car.Id).Status);

        var firstResult = CreateCarStore(first).Take(Qr, "jan");
        Assert.Null(firstResult.Error);

        // Token xmin w drugim kontekście jest już nieaktualny → konflikt zamiast nadpisania.
        Assert.Throws<DbUpdateConcurrencyException>(() => CreateCarStore(second).Take(Qr, "anna"));

        var saved = ReadCar(database, car.Id);
        Assert.Equal(KeyStatus.InUse, saved.Status);
        Assert.Equal("jan", saved.HeldBy);
        var log = Assert.Single(ReadLogs(database, car.Id));
        Assert.Equal("jan", log.Username);
    }

    [Fact]
    public async Task Update_ChangedRegistration_KeepsQrCodes()
    {
        var database = await postgres.CreateDatabaseAsync();
        var original = AddCar(database, "01AB", "K-O-01", "SB 12345");
        var spare = AddCar(database, "02AB", "K-Z-01", "SB 12345");

        using (var db = database.CreateContext())
        {
            // Formularz wysyła obecny kod QR, inną wielkością liter – to nie jest zmiana kodu.
            var result = CreateCarStore(db).Update(original.Id, new CarWriteRequest
            {
                Brand = "Toyota",
                Model = "Corolla",
                Registration = "sb 99999",
                KeyNumber = "K-O-01",
                QrCode = "01ab",
            });
            Assert.Null(result.Error);
        }

        var savedOriginal = ReadCar(database, original.Id);
        var savedSpare = ReadCar(database, spare.Id);
        // Tablice zmieniają się dla całego pojazdu, kody QR (naklejki) zostają.
        Assert.Equal("SB 99999", savedOriginal.Registration);
        Assert.Equal("SB 99999", savedSpare.Registration);
        Assert.Equal("01AB", savedOriginal.QrCode);
        Assert.Equal("02AB", savedSpare.QrCode);
    }

    [Fact]
    public async Task Update_WithoutQrCode_KeepsQrCode()
    {
        var database = await postgres.CreateDatabaseAsync();
        var car = AddCar(database, "01AB", "K-O-01", "SB 12345");

        using (var db = database.CreateContext())
        {
            var result = CreateCarStore(db).Update(car.Id, new CarWriteRequest
            {
                Registration = "SB 54321",
                QrCode = "",
            });
            Assert.Null(result.Error);
        }

        var saved = ReadCar(database, car.Id);
        Assert.Equal("SB 54321", saved.Registration);
        Assert.Equal("01AB", saved.QrCode);
    }

    private static void TakeAs(TestDatabase database, string loginId)
    {
        using var db = database.CreateContext();
        var result = CreateCarStore(db).Take(Qr, loginId);
        Assert.Null(result.Error);
    }
}
