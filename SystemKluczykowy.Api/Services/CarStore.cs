using System.Text.RegularExpressions;
using SystemKluczykowy.Api.Data;
using SystemKluczykowy.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace SystemKluczykowy.Api.Services;

// Operacje na rejestrze kluczy (zabranie, zwrot, CRUD, historia).
//
// Zasada: każda operacja najpierw waliduje, potem zmienia stan klucza i dopisuje wpisy
// do historii, a na końcu robi JEDEN SaveChanges() – jedna transakcja, więc stan
// i historia nie mogą się rozjechać. Równoczesne zmiany tego samego klucza wykrywa
// token współbieżności Car.Version (xmin) – kontroler zamienia je na 409.
public class CarStore
{
    private const int MaxNoteLength = 2000;
    private const string NoteTooLongMessage = "Notatka jest za długa (max 2000 znaków).";
    private const string LostClosedSessionNote = "Oznaczony jako zagubiony";

    // Format nazwy kluczyka: K-O-01 (oryginał) / K-Z-01 (zapas), wielkość liter bez znaczenia.
    private static readonly Regex KeyNumberFormat = new(@"^K-[OZ]-\d{2,}$", RegexOptions.IgnoreCase | RegexOptions.Compiled);
    // Format kodu QR: 3–50 znaków, litery, cyfry i myślniki.
    private static readonly Regex QrCodeFormat = new(@"^[A-Za-z0-9-]{3,50}$", RegexOptions.Compiled);

    private readonly AppDbContext _db;
    private readonly UserService _users;

    public CarStore(AppDbContext db, UserService users)
    {
        _db = db;
        _users = users;
    }

    public IReadOnlyList<Car> GetAll()
    {
        return _db.Cars
            .AsNoTracking()
            .OrderBy(c => c.Id)
            .ToList();
    }

    public IReadOnlyList<Car> GetRegistry()
    {
        return _db.Cars
            .AsNoTracking()
            .OrderBy(c => c.Status == KeyStatus.InUse ? 0 : 1)
            .ThenByDescending(c => c.TakenAt)
            .ThenBy(c => c.Id)
            .ToList();
    }

    public Car? FindByQrCode(string qrCode)
    {
        var code = qrCode.Trim().ToLowerInvariant();
        return _db.Cars
            .AsNoTracking()
            .FirstOrDefault(c => c.QrCode.ToLower() == code);
    }

    public Car? FindById(int id) =>
        _db.Cars.AsNoTracking().FirstOrDefault(c => c.Id == id);

    // Zabranie klucza: FREE → IN_USE (albo przejęcie IN_USE przy force=true).
    public StoreResult<Car> Take(string qrCode, string loginId, bool force = false, string? note = null)
    {
        // Walidacja przed jakąkolwiek zmianą – zbyt długa notatka nie może zostawić
        // zamkniętej sesji poprzedniego posiadacza.
        var noteValue = NormalizeNote(note);
        if (noteValue?.Length > MaxNoteLength)
        {
            return StoreResult<Car>.Invalid(NoteTooLongMessage);
        }

        var car = FindTracked(qrCode);
        if (car is null)
        {
            return StoreResult<Car>.NotFound("Nie znaleziono kluczyka.");
        }

        if (car.Status == KeyStatus.Lost)
        {
            return StoreResult<Car>.Invalid("Kluczyk jest oznaczony jako zagubiony.");
        }

        var now = DateTime.UtcNow;

        if (car.Status == KeyStatus.InUse)
        {
            var holder = car.HeldBy?.Trim() ?? string.Empty;
            if (string.Equals(holder, loginId, StringComparison.OrdinalIgnoreCase))
            {
                return StoreResult<Car>.Invalid("To auto jest już u Ciebie.");
            }

            if (!force)
            {
                return StoreResult<Car>.Invalid("Auto nie zostało oddane w aplikacji. Potwierdź przejęcie.");
            }

            CloseOpenTakeSession(car, holder, loginId, now);
        }

        car.Status = KeyStatus.InUse;
        car.HeldBy = loginId;
        car.TakenAt = now;
        car.ReturnedBy = null;
        car.ReturnedAt = null;
        car.Note = noteValue;

        AddLog(car, CarLogActions.Take, loginId, now, car.Note);

        _db.SaveChanges();
        return StoreResult<Car>.Ok(car);
    }

    // Zamyka sesję poprzedniego posiadacza przy wymuszonym przejęciu klucza.
    // Tylko dodaje wpis – zapis robi wywołujący, razem z resztą zmian.
    private void CloseOpenTakeSession(Car car, string previousHolder, string takenOverBy, DateTime now)
    {
        if (string.IsNullOrWhiteSpace(previousHolder))
        {
            previousHolder = takenOverBy;
        }

        AddLog(car, CarLogActions.ForceReturn, previousHolder, now, takenOverBy);
    }

    // Zwrot klucza po kodzie QR: IN_USE → FREE albo LOST → FREE.
    // Oddać może każdy zalogowany (także cudzy klucz – np. za kolegę); historia zapisuje,
    // kto faktycznie oddał. Zwrot zagubionego klucza dopisuje FOUND + RETURN.
    public StoreResult<Car> Return(string qrCode, string loginId)
    {
        var car = FindTracked(qrCode);
        if (car is null)
        {
            return StoreResult<Car>.NotFound("Nie znaleziono kluczyka.");
        }

        if (car.Status == KeyStatus.Free)
        {
            return StoreResult<Car>.Invalid("To auto jest już oddane.");
        }

        var now = DateTime.UtcNow;
        var wasLost = car.Status == KeyStatus.Lost;
        var returnNote = NormalizeNote(car.Note);

        car.Status = KeyStatus.Free;
        car.HeldBy = null;
        car.TakenAt = null;
        car.LostAt = null;
        car.LostBy = null;
        car.ReturnedBy = loginId;
        car.ReturnedAt = now;
        car.Note = null;

        if (wasLost)
        {
            AddLog(car, CarLogActions.Found, loginId, now, $"Odnaleziony przy zwrocie przez {loginId}");
        }

        AddLog(car, CarLogActions.Return, loginId, now, returnNote);

        _db.SaveChanges();
        return StoreResult<Car>.Ok(car);
    }

    // Zwrot z panelu admina: tylko klucz w użyciu.
    public StoreResult<Car> ReturnById(int id, string loginId)
    {
        var car = _db.Cars.FirstOrDefault(c => c.Id == id);
        if (car is null)
        {
            return StoreResult<Car>.NotFound("Nie znaleziono auta.");
        }

        if (car.Status != KeyStatus.InUse)
        {
            return StoreResult<Car>.Invalid("Auto nie jest aktualnie w użyciu.");
        }

        var now = DateTime.UtcNow;
        var returnNote = NormalizeNote(car.Note);

        car.Status = KeyStatus.Free;
        car.HeldBy = null;
        car.TakenAt = null;
        car.ReturnedBy = loginId;
        car.ReturnedAt = now;
        car.Note = null;

        AddLog(car, CarLogActions.Return, loginId, now, returnNote);

        _db.SaveChanges();
        return StoreResult<Car>.Ok(car);
    }

    // Dodanie nowego klucza (QrCode musi być unikalny).
    public StoreResult<Car> Create(CarWriteRequest request)
    {
        var result = BuildNewCar(request);
        if (result.Error is not null)
        {
            return result;
        }

        _db.Cars.Add(result.Value!);
        _db.SaveChanges();
        return result;
    }

    // Dodanie pary kluczy jednego pojazdu (oryginał + zapas) w JEDNEJ transakcji:
    // zapisują się oba albo żaden. Każdy klucz przechodzi tę samą walidację co w Create.
    public StoreResult<IReadOnlyList<Car>> CreatePair(CarPairRequest request)
    {
        var originalRequest = new CarWriteRequest
        {
            Brand = request.Brand,
            Model = request.Model,
            Registration = request.Registration,
            KeyNumber = request.Original?.KeyNumber ?? string.Empty,
            QrCode = request.Original?.QrCode ?? string.Empty,
        };
        var spareRequest = new CarWriteRequest
        {
            Brand = request.Brand,
            Model = request.Model,
            Registration = request.Registration,
            KeyNumber = request.Spare?.KeyNumber ?? string.Empty,
            QrCode = request.Spare?.QrCode ?? string.Empty,
        };

        if (GetKeyKind(originalRequest.KeyNumber) != "O" || GetKeyKind(spareRequest.KeyNumber) != "Z")
        {
            return StoreResult<IReadOnlyList<Car>>.Invalid(
                "Para kluczy to klucz oryginalny (K-O-..) i zapasowy (K-Z-..).");
        }

        if (string.Equals(originalRequest.QrCode.Trim(), spareRequest.QrCode.Trim(), StringComparison.OrdinalIgnoreCase))
        {
            return StoreResult<IReadOnlyList<Car>>.Invalid("Klucz oryginalny i zapasowy muszą mieć różne kody QR.");
        }

        // Walidacja obu kluczy przed jakimkolwiek zapisem.
        var original = BuildNewCar(originalRequest);
        if (original.Error is not null)
        {
            return StoreResult<IReadOnlyList<Car>>.Invalid(original.Message!);
        }

        var spare = BuildNewCar(spareRequest);
        if (spare.Error is not null)
        {
            return StoreResult<IReadOnlyList<Car>>.Invalid(spare.Message!);
        }

        _db.Cars.Add(original.Value!);
        _db.Cars.Add(spare.Value!);
        _db.SaveChanges();
        return StoreResult<IReadOnlyList<Car>>.Ok([original.Value!, spare.Value!]);
    }

    // Walidacja i zbudowanie nowego klucza – bez zapisu do bazy.
    private StoreResult<Car> BuildNewCar(CarWriteRequest request)
    {
        var payload = NormalizePayload(request);
        if (payload.error is not null)
        {
            return StoreResult<Car>.Invalid(payload.error);
        }

        var data = payload.data!;

        if (!KeyNumberFormat.IsMatch(data.KeyNumber))
        {
            return StoreResult<Car>.Invalid("Nieprawidłowa nazwa kluczyka. Wymagany format: K-O-01 (oryginał) lub K-Z-01 (zapas).");
        }

        if (!QrCodeFormat.IsMatch(data.QrCode))
        {
            return StoreResult<Car>.Invalid("Nieprawidłowy kod QR. Dozwolone 3–50 znaków: litery, cyfry i myślnik.");
        }

        if (PlateKindExists(data.Registration, data.KeyNumber))
        {
            var kind = GetKeyKind(data.KeyNumber);
            return StoreResult<Car>.Invalid(kind == "Z"
                ? "Ten pojazd ma już klucz zapasowy."
                : "Ten pojazd ma już klucz oryginalny.");
        }

        if (KeyNumberExists(data.KeyNumber))
        {
            return StoreResult<Car>.Invalid("Ta nazwa kluczyka jest już używana.");
        }

        if (QrExists(data.QrCode))
        {
            return StoreResult<Car>.Invalid("Ten kod QR jest już przypisany do innego kluczyka.");
        }

        var car = new Car
        {
            Brand = data.Brand,
            Model = data.Model!,
            Registration = data.Registration,
            KeyNumber = data.KeyNumber,
            QrCode = data.QrCode,
            Status = KeyStatus.Free,
        };

        return StoreResult<Car>.Ok(car);
    }

    public StoreResult<Car> Update(int id, CarWriteRequest request)
    {
        var car = _db.Cars.FirstOrDefault(c => c.Id == id);
        if (car is null)
        {
            return StoreResult<Car>.NotFound("Nie znaleziono auta.");
        }

        var newPlate = request.Registration?.Trim().ToUpperInvariant();
        if (string.IsNullOrWhiteSpace(newPlate))
        {
            return StoreResult<Car>.Invalid("Podaj nowe tablice rejestracyjne.");
        }

        var keyNumber = string.IsNullOrWhiteSpace(request.KeyNumber) ? car.KeyNumber : request.KeyNumber.Trim();
        // Kod QR raz nadany nie zmienia się automatycznie – zmiana tablic NIE zmienia QR
        // (naklejki zostają ważne). Nowy kod przyjmujemy tylko, gdy przyszedł jawnie,
        // jest niepusty i różni się od obecnego; unikalność sprawdzamy niżej.
        var requestedQr = request.QrCode?.Trim();
        var qrChanged = !string.IsNullOrEmpty(requestedQr) &&
            !string.Equals(requestedQr, car.QrCode, StringComparison.OrdinalIgnoreCase);
        var qrCode = qrChanged ? requestedQr! : car.QrCode;
        var brand = string.IsNullOrWhiteSpace(request.Brand) ? car.Brand : request.Brand.Trim();
        var model = string.IsNullOrWhiteSpace(request.Model) ? car.Model : request.Model.Trim();
        if (string.IsNullOrWhiteSpace(model))
        {
            model = "-";
        }

        // Zmiana tablic przenosi na nowe tablice cały pojazd – wszystkie klucze z obecnymi tablicami.
        var oldPlate = car.Registration.Trim().ToUpperInvariant();
        var group = _db.Cars
            .Where(c => c.Registration.ToUpper() == oldPlate)
            .ToList();
        var groupIds = group.Select(c => c.Id).ToHashSet();

        // Rodzaj klucza (O/Z) sprawdzamy według NOWEJ nazwy kluczyka – to ona zostanie zapisana.
        if (PlateKindExists(newPlate, keyNumber, groupIds) || SiblingHasKind(group, id, keyNumber))
        {
            var kind = GetKeyKind(keyNumber);
            return StoreResult<Car>.Invalid(kind == "Z"
                ? "Ten pojazd ma już klucz zapasowy z takimi tablicami."
                : "Ten pojazd ma już klucz oryginalny z takimi tablicami.");
        }

        if (KeyNumberExists(keyNumber, id))
        {
            return StoreResult<Car>.Invalid("Ta nazwa kluczyka jest już używana.");
        }

        if (qrChanged && QrExists(qrCode, id))
        {
            return StoreResult<Car>.Invalid("Ten kod QR jest już przypisany do innego kluczyka.");
        }

        car.Brand = brand;
        car.Model = model;
        car.KeyNumber = keyNumber;
        if (qrChanged)
        {
            car.QrCode = qrCode;
        }

        foreach (var member in group)
        {
            member.Registration = newPlate;
        }

        _db.SaveChanges();
        return StoreResult<Car>.Ok(car);
    }

    public StoreResult<Car> UpdateNote(int id, string? note)
    {
        var value = NormalizeNote(note);
        if (value?.Length > MaxNoteLength)
        {
            return StoreResult<Car>.Invalid(NoteTooLongMessage);
        }

        var car = _db.Cars.FirstOrDefault(c => c.Id == id);
        if (car is null)
        {
            return StoreResult<Car>.NotFound("Nie znaleziono auta.");
        }

        car.Note = value;

        // Notatka w historii należy do bieżącej sesji – zmieniamy ją tylko, gdy klucz
        // jest w użyciu. Inaczej edycja nadpisałaby notatkę zamkniętej, cudzej sesji.
        if (car.Status == KeyStatus.InUse)
        {
            var takeLog = _db.CarLogs
                .Where(l => l.CarId == id && l.Action == CarLogActions.Take)
                .OrderByDescending(l => l.Timestamp)
                .ThenByDescending(l => l.Id)
                .FirstOrDefault();

            if (takeLog is not null)
            {
                takeLog.Note = car.Note;
            }
        }

        _db.SaveChanges();
        return StoreResult<Car>.Ok(car);
    }

    public StoreResult<bool> Delete(int id)
    {
        var car = _db.Cars.FirstOrDefault(c => c.Id == id);
        if (car is null)
        {
            return StoreResult<bool>.NotFound("Nie znaleziono auta.");
        }

        if (car.Status == KeyStatus.InUse)
        {
            return StoreResult<bool>.Conflict("Nie można usunąć auta, które jest aktualnie w użyciu.");
        }

        // Klucz obcy car_logs → cars (Restrict) nie pozwala skasować klucza z historią.
        if (_db.CarLogs.Any(l => l.CarId == id))
        {
            return StoreResult<bool>.Conflict("Nie można usunąć auta, które ma historię wypożyczeń.");
        }

        _db.Cars.Remove(car);
        _db.SaveChanges();
        return StoreResult<bool>.Ok(true);
    }

    public StoreResult<Car> MarkLost(int id, string markedBy)
    {
        var car = _db.Cars.FirstOrDefault(c => c.Id == id);
        if (car is null)
        {
            return StoreResult<Car>.NotFound("Nie znaleziono auta.");
        }

        if (car.Status == KeyStatus.Lost)
        {
            return StoreResult<Car>.Invalid("Kluczyk jest już oznaczony jako zagubiony.");
        }

        var now = DateTime.UtcNow;

        // Klucz w użyciu: najpierw zamykamy otwartą sesję, żeby w historii nie wisiała
        // wiecznie jako "W użyciu".
        if (car.Status == KeyStatus.InUse)
        {
            AddLog(car, CarLogActions.Return, markedBy, now, LostClosedSessionNote);
        }

        car.Status = KeyStatus.Lost;
        car.HeldBy = null;
        car.TakenAt = null;
        car.LostAt = now;
        car.LostBy = markedBy;
        car.Note = null;

        AddLog(car, CarLogActions.Lost, markedBy, now, null);

        _db.SaveChanges();
        return StoreResult<Car>.Ok(car);
    }

    public StoreResult<Car> MarkFound(int id, string foundBy)
    {
        var car = _db.Cars.FirstOrDefault(c => c.Id == id);
        if (car is null)
        {
            return StoreResult<Car>.NotFound("Nie znaleziono auta.");
        }

        if (car.Status != KeyStatus.Lost)
        {
            return StoreResult<Car>.Invalid("Kluczyk nie jest oznaczony jako zagubiony.");
        }

        car.Status = KeyStatus.Free;
        car.LostAt = null;
        car.LostBy = null;

        AddLog(car, CarLogActions.Found, foundBy, DateTime.UtcNow, null);

        _db.SaveChanges();
        return StoreResult<Car>.Ok(car);
    }

    private void AddLog(Car car, string action, string username, DateTime timestamp, string? note)
    {
        _db.CarLogs.Add(new CarLog
        {
            CarId = car.Id,
            Username = username,
            Action = action,
            Timestamp = timestamp,
            Note = note,
        });
    }

    private static string? NormalizeNote(string? note)
    {
        var value = note?.Trim();
        return string.IsNullOrEmpty(value) ? null : value;
    }

    private Car? FindTracked(string qrCode)
    {
        var code = qrCode.Trim().ToLowerInvariant();
        return _db.Cars.FirstOrDefault(c => c.QrCode.ToLower() == code);
    }

    private bool PlateKindExists(string plate, string keyNumber, int? excludeId = null)
        => PlateKindExists(plate, keyNumber, excludeId is null ? [] : [excludeId.Value]);

    // Sprawdza, czy dla tej rejestracji istnieje już klucz tego samego rodzaju (O/Z).
    private bool PlateKindExists(string plate, string keyNumber, IReadOnlyCollection<int> excludeIds)
    {
        var normalized = plate.ToUpperInvariant();
        var kind = GetKeyKind(keyNumber);

        return _db.Cars
            .Where(c => c.Registration.ToUpper() == normalized && !excludeIds.Contains(c.Id))
            .AsEnumerable()
            .Any(c => GetKeyKind(c.KeyNumber) == kind);
    }

    // Czy inny klucz tego samego pojazdu (te same obecne tablice) ma już rodzaj nowej nazwy kluczyka –
    // np. zmiana K-O-05 na K-Z-05, gdy pojazd ma już zapas.
    private static bool SiblingHasKind(IEnumerable<Car> group, int carId, string keyNumber)
    {
        var kind = GetKeyKind(keyNumber);
        return group.Any(c => c.Id != carId && GetKeyKind(c.KeyNumber) == kind);
    }

    private bool KeyNumberExists(string keyNumber, int? excludeId = null)
    {
        var normalized = keyNumber.Trim().ToUpperInvariant();
        return _db.Cars.Any(c =>
            c.KeyNumber.ToUpper() == normalized &&
            (!excludeId.HasValue || c.Id != excludeId.Value));
    }

    private static string GetKeyKind(string keyNumber)
    {
        var value = keyNumber.Trim().ToUpperInvariant();
        return value.StartsWith("K-Z-", StringComparison.Ordinal) ? "Z" : "O";
    }

    private bool QrExists(string qrCode, int? excludeId = null)
    {
        var normalized = qrCode.ToLowerInvariant();
        return _db.Cars.Any(c =>
            c.QrCode.ToLower() == normalized &&
            (!excludeId.HasValue || c.Id != excludeId.Value));
    }

    private static (CarWriteRequest? data, string? error) NormalizePayload(CarWriteRequest request)
    {
        var model = request.Model?.Trim();
        var data = new CarWriteRequest
        {
            Brand = request.Brand?.Trim() ?? string.Empty,
            Model = string.IsNullOrEmpty(model) ? "-" : model,
            Registration = request.Registration?.Trim().ToUpperInvariant() ?? string.Empty,
            KeyNumber = request.KeyNumber?.Trim() ?? string.Empty,
            QrCode = request.QrCode?.Trim() ?? string.Empty,
        };

        if (string.IsNullOrWhiteSpace(data.Brand) ||
            string.IsNullOrWhiteSpace(data.Registration) ||
            string.IsNullOrWhiteSpace(data.KeyNumber) ||
            string.IsNullOrWhiteSpace(data.QrCode))
        {
            return (null, "Uzupełnij markę, tablice, nazwę kluczyka i kod QR.");
        }

        return (data, null);
    }

    // Historia klucza z ostatnich 30 dni, od najnowszych:
    // - sesje TAKE → RETURN / FORCE_RETURN (EventType = SESSION),
    // - zdarzenia LOST i FOUND jako osobne rekordy.
    public IReadOnlyList<CarHistoryRecord> GetHistory(int carId)
    {
        var cutoff = DateTime.UtcNow.AddDays(-30);
        var logs = _db.CarLogs
            .AsNoTracking()
            .Where(l => l.CarId == carId && l.Timestamp >= cutoff)
            .OrderBy(l => l.Timestamp)
            .ThenBy(l => l.Id)
            .ToList();

        var records = new List<CarHistoryRecord>();
        CarHistoryRecord? open = null;

        foreach (var log in logs)
        {
            switch (log.Action)
            {
                case CarLogActions.Take:
                    open = new CarHistoryRecord
                    {
                        Id = log.Id,
                        CarId = carId,
                        EventType = HistoryEventTypes.Session,
                        User = log.Username,
                        UserDisplayName = GetDisplayName(log.Username),
                        TakenAt = log.Timestamp,
                        Status = "W użyciu",
                        Note = log.Note,
                    };
                    records.Add(open);
                    break;

                case CarLogActions.Return:
                case CarLogActions.ForceReturn:
                {
                    var byTakeover = log.Action == CarLogActions.ForceReturn;
                    // W FORCE_RETURN notatka to login przejmującego, a nie notatka sesji.
                    var returnNote = byTakeover ? null : log.Note;

                    if (open is not null)
                    {
                        open.ReturnedAt = log.Timestamp;
                        open.ReturnedBy = log.Username;
                        open.ReturnedByDisplayName = GetDisplayName(log.Username);
                        open.DurationMinutes = (int)Math.Round((log.Timestamp - open.TakenAt).TotalMinutes);
                        open.ClosedByTakeover = byTakeover;
                        open.Status = "Zwrócony";
                        if (!string.IsNullOrWhiteSpace(returnNote))
                        {
                            open.Note = returnNote;
                        }
                        open = null;
                    }
                    else
                    {
                        // Zwrot bez zabrania w oknie 30 dni (np. TAKE starszy niż 30 dni
                        // albo zwrot zagubionego klucza).
                        records.Add(new CarHistoryRecord
                        {
                            Id = log.Id,
                            CarId = carId,
                            EventType = HistoryEventTypes.Session,
                            User = log.Username,
                            UserDisplayName = GetDisplayName(log.Username),
                            TakenAt = log.Timestamp,
                            ReturnedAt = log.Timestamp,
                            ReturnedBy = log.Username,
                            ReturnedByDisplayName = GetDisplayName(log.Username),
                            DurationMinutes = 0,
                            ClosedByTakeover = byTakeover,
                            Status = "Zwrócony",
                            Note = returnNote,
                        });
                    }
                    break;
                }

                case CarLogActions.Lost:
                case CarLogActions.Found:
                {
                    var isLost = log.Action == CarLogActions.Lost;
                    records.Add(new CarHistoryRecord
                    {
                        Id = log.Id,
                        CarId = carId,
                        EventType = isLost ? HistoryEventTypes.Lost : HistoryEventTypes.Found,
                        User = log.Username,
                        UserDisplayName = GetDisplayName(log.Username),
                        TakenAt = log.Timestamp,
                        Status = isLost ? "Zagubiony" : "Odnaleziony",
                        Note = log.Note,
                    });
                    break;
                }
            }
        }

        records.Reverse();
        return records;
    }

    private string GetDisplayName(string username)
    {
        return _users.GetDisplayName(username);
    }
}
