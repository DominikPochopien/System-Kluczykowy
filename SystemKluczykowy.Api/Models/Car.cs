using System.ComponentModel.DataAnnotations;

namespace SystemKluczykowy.Api.Models;

public class Car
{
    public int Id { get; set; }
    public string Brand { get; set; } = string.Empty;
    public string Model { get; set; } = string.Empty;
    public string Registration { get; set; } = string.Empty;
    public string KeyNumber { get; set; } = string.Empty;
    public string QrCode { get; set; } = string.Empty;
    public KeyStatus Status { get; set; } = KeyStatus.Free;
    public string? HeldBy { get; set; }
    public DateTime? TakenAt { get; set; }
    public string? ReturnedBy { get; set; }
    public DateTime? ReturnedAt { get; set; }
    public DateTime? LostAt { get; set; }
    public string? LostBy { get; set; }
    public string? Note { get; set; }

    // Token współbieżności. Npgsql mapuje właściwość uint z [Timestamp] na systemową
    // kolumnę PostgreSQL xmin (zmienia się przy każdej modyfikacji wiersza), więc nie
    // potrzebuje osobnej kolumny ani migracji. Gdy dwie osoby zmieniają ten sam klucz
    // jednocześnie, druga dostaje DbUpdateConcurrencyException → 409.
    [Timestamp]
    public uint Version { get; set; }
}

public class CarActionRequest
{
    [Required(ErrorMessage = "Brak kodu QR.")]
    [MaxLength(50, ErrorMessage = "Kod QR może mieć najwyżej 50 znaków.")]
    public string QrCode { get; set; } = string.Empty;

    public bool Force { get; set; }

    [MaxLength(2000, ErrorMessage = "Notatka jest za długa (max 2000 znaków).")]
    public string? Note { get; set; }
}

public class CarWriteRequest
{
    [Required(ErrorMessage = "Podaj markę.")]
    [MaxLength(100, ErrorMessage = "Marka może mieć najwyżej 100 znaków.")]
    public string Brand { get; set; } = string.Empty;

    // Model jest opcjonalny – pusty zapisujemy jako "-".
    [MaxLength(100, ErrorMessage = "Model może mieć najwyżej 100 znaków.")]
    public string? Model { get; set; }

    [Required(ErrorMessage = "Podaj tablice rejestracyjne.")]
    [MaxLength(30, ErrorMessage = "Tablice rejestracyjne mogą mieć najwyżej 30 znaków.")]
    public string Registration { get; set; } = string.Empty;

    [Required(ErrorMessage = "Podaj nazwę kluczyka.")]
    [MaxLength(50, ErrorMessage = "Nazwa kluczyka może mieć najwyżej 50 znaków.")]
    public string KeyNumber { get; set; } = string.Empty;

    [Required(ErrorMessage = "Podaj kod QR.")]
    [MaxLength(50, ErrorMessage = "Kod QR może mieć najwyżej 50 znaków.")]
    public string QrCode { get; set; } = string.Empty;
}

// Para kluczy jednego pojazdu (oryginał K-O-.. + zapas K-Z-..) dodawana jedną operacją.
public class CarPairRequest
{
    [Required(ErrorMessage = "Podaj markę.")]
    [MaxLength(100, ErrorMessage = "Marka może mieć najwyżej 100 znaków.")]
    public string Brand { get; set; } = string.Empty;

    [MaxLength(100, ErrorMessage = "Model może mieć najwyżej 100 znaków.")]
    public string? Model { get; set; }

    [Required(ErrorMessage = "Podaj tablice rejestracyjne.")]
    [MaxLength(30, ErrorMessage = "Tablice rejestracyjne mogą mieć najwyżej 30 znaków.")]
    public string Registration { get; set; } = string.Empty;

    [Required(ErrorMessage = "Brak danych klucza oryginalnego.")]
    public CarKeySlot Original { get; set; } = new();

    [Required(ErrorMessage = "Brak danych klucza zapasowego.")]
    public CarKeySlot Spare { get; set; } = new();
}

public class CarKeySlot
{
    [Required(ErrorMessage = "Podaj nazwę kluczyka.")]
    [MaxLength(50, ErrorMessage = "Nazwa kluczyka może mieć najwyżej 50 znaków.")]
    public string KeyNumber { get; set; } = string.Empty;

    [Required(ErrorMessage = "Podaj kod QR.")]
    [MaxLength(50, ErrorMessage = "Kod QR może mieć najwyżej 50 znaków.")]
    public string QrCode { get; set; } = string.Empty;
}

public class CarNoteRequest
{
    [MaxLength(2000, ErrorMessage = "Notatka jest za długa (max 2000 znaków).")]
    public string? Note { get; set; }
}
