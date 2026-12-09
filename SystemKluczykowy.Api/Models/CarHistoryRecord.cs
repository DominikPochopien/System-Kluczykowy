namespace SystemKluczykowy.Api.Models;

// Rodzaje rekordów w historii klucza.
public static class HistoryEventTypes
{
    // Sesja TAKE → RETURN / FORCE_RETURN (albo wciąż otwarta).
    public const string Session = "SESSION";

    // Oznaczenie klucza jako zagubionego.
    public const string Lost = "LOST";

    // Odnalezienie klucza.
    public const string Found = "FOUND";
}

public class CarHistoryRecord
{
    public int Id { get; set; }
    public int CarId { get; set; }

    // SESSION / LOST / FOUND – patrz HistoryEventTypes.
    public string EventType { get; set; } = HistoryEventTypes.Session;

    // SESSION: kto zabrał. LOST/FOUND: kto oznaczył.
    public string User { get; set; } = string.Empty;
    public string UserDisplayName { get; set; } = string.Empty;

    // SESSION: kiedy zabrano. LOST/FOUND: kiedy zdarzenie nastąpiło.
    public DateTime TakenAt { get; set; }
    public DateTime? ReturnedAt { get; set; }
    public string? ReturnedBy { get; set; }
    public string? ReturnedByDisplayName { get; set; }
    public int? DurationMinutes { get; set; }

    // Sesja zamknięta automatycznie, bo klucz przejęła inna osoba (wpis FORCE_RETURN).
    public bool ClosedByTakeover { get; set; }

    // Etykieta do wyświetlenia ("W użyciu", "Zwrócony", "Zagubiony", "Odnaleziony").
    public string Status { get; set; } = string.Empty;
    public string? Note { get; set; }
}
