namespace SystemKluczykowy.Api.Models;

// Klucz w odpowiedziach API. Encja Car nie wychodzi poza serwer
// (np. token współbieżności Version zostaje w środku).
public sealed class CarDto
{
    public int Id { get; init; }
    public string Brand { get; init; } = string.Empty;
    public string Model { get; init; } = string.Empty;
    public string Registration { get; init; } = string.Empty;
    public string KeyNumber { get; init; } = string.Empty;
    public string QrCode { get; init; } = string.Empty;
    public KeyStatus Status { get; init; }
    public string? HeldBy { get; init; }
    public DateTime? TakenAt { get; init; }
    public string? ReturnedBy { get; init; }
    public DateTime? ReturnedAt { get; init; }
    public DateTime? LostAt { get; init; }
    public string? LostBy { get; init; }
    public string? Note { get; init; }

    // Pełne dane – dla admina.
    public static CarDto FromEntity(Car car) => new()
    {
        Id = car.Id,
        Brand = car.Brand,
        Model = car.Model,
        Registration = car.Registration,
        KeyNumber = car.KeyNumber,
        QrCode = car.QrCode,
        Status = car.Status,
        HeldBy = car.HeldBy,
        TakenAt = car.TakenAt,
        ReturnedBy = car.ReturnedBy,
        ReturnedAt = car.ReturnedAt,
        LostAt = car.LostAt,
        LostBy = car.LostBy,
        Note = car.Note,
    };

    // Widok pracownika: posiadacza i notatkę widzi tylko, gdy klucz jest u niego;
    // nie widzi, kto zgłosił zgubienie ani kto ostatnio oddał.
    public static CarDto ForEmployee(Car car, string loginId)
    {
        var holder = car.HeldBy?.Trim() ?? string.Empty;
        var isMine = holder.Length > 0 && string.Equals(holder, loginId, StringComparison.OrdinalIgnoreCase);

        return new CarDto
        {
            Id = car.Id,
            Brand = car.Brand,
            Model = car.Model,
            Registration = car.Registration,
            KeyNumber = car.KeyNumber,
            QrCode = car.QrCode,
            Status = car.Status,
            HeldBy = isMine ? car.HeldBy : null,
            TakenAt = car.TakenAt,
            ReturnedBy = null,
            ReturnedAt = car.ReturnedAt,
            LostAt = car.LostAt,
            LostBy = null,
            Note = isMine ? car.Note : null,
        };
    }
}
