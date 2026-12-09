namespace SystemKluczykowy.Api.Services;

// Rodzaj błędu operacji – kontroler zamienia go na kod HTTP
// (zamiast zgadywać po treści komunikatu).
public enum StoreError
{
    // 400 – niepoprawne dane albo operacja niedozwolona w obecnym stanie.
    Invalid,

    // 404 – brak rekordu.
    NotFound,

    // 409 – konflikt ze stanem (np. usuwanie klucza w użyciu).
    Conflict,
}

// Wynik operacji CarStore: wartość albo błąd z komunikatem dla użytkownika.
public sealed class StoreResult<T>
{
    private StoreResult(T? value, StoreError? error, string? message)
    {
        Value = value;
        Error = error;
        Message = message;
    }

    public T? Value { get; }
    public StoreError? Error { get; }
    public string? Message { get; }

    public static StoreResult<T> Ok(T value) => new(value, null, null);
    public static StoreResult<T> Invalid(string message) => new(default, StoreError.Invalid, message);
    public static StoreResult<T> NotFound(string message) => new(default, StoreError.NotFound, message);
    public static StoreResult<T> Conflict(string message) => new(default, StoreError.Conflict, message);
}
