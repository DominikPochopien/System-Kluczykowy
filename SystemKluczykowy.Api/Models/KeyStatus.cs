using System.Text.Json.Serialization;

namespace SystemKluczykowy.Api.Models;

// Stan klucza. W bazie i w JSON zapisywany jako dotychczasowe napisy
// "FREE" / "IN_USE" / "LOST" – dane w bazie i kontrakt API się nie zmieniają.
[JsonConverter(typeof(JsonStringEnumConverter<KeyStatus>))]
public enum KeyStatus
{
    [JsonStringEnumMemberName(KeyStatusCodes.Free)]
    Free,

    [JsonStringEnumMemberName(KeyStatusCodes.InUse)]
    InUse,

    [JsonStringEnumMemberName(KeyStatusCodes.Lost)]
    Lost,
}

// Konwersja KeyStatus <-> napis w kolumnie cars.Status (używana w AppDbContext).
public static class KeyStatusCodes
{
    public const string Free = "FREE";
    public const string InUse = "IN_USE";
    public const string Lost = "LOST";

    public static string ToCode(KeyStatus status) => status switch
    {
        KeyStatus.Free => Free,
        KeyStatus.InUse => InUse,
        KeyStatus.Lost => Lost,
        _ => throw new ArgumentOutOfRangeException(nameof(status), status, "Nieznany status klucza."),
    };

    public static KeyStatus FromCode(string code) => code.Trim().ToUpperInvariant() switch
    {
        Free => KeyStatus.Free,
        InUse => KeyStatus.InUse,
        Lost => KeyStatus.Lost,
        _ => throw new InvalidOperationException($"Nieznany status klucza w bazie: '{code}'."),
    };
}
