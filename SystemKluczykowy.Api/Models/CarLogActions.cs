namespace SystemKluczykowy.Api.Models;

// Rodzaje wpisów w tabeli car_logs (kolumna action).
public static class CarLogActions
{
    // Zabranie klucza – otwiera sesję.
    public const string Take = "TAKE";

    // Zwrot klucza – zamyka sesję.
    public const string Return = "RETURN";

    // Automatyczne zamknięcie sesji poprzedniego posiadacza, gdy klucz przejmuje ktoś inny.
    // Username = poprzedni posiadacz, Note = login osoby, która przejęła klucz.
    public const string ForceReturn = "FORCE_RETURN";

    // Oznaczenie klucza jako zagubionego.
    public const string Lost = "LOST";

    // Odnalezienie klucza (przez admina albo przy zwrocie zagubionego klucza).
    public const string Found = "FOUND";
}
