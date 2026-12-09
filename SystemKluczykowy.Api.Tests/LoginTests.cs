using SystemKluczykowy.Api.Tests.Infrastructure;
using static SystemKluczykowy.Api.Tests.Infrastructure.TestData;

namespace SystemKluczykowy.Api.Tests;

// Logowanie (UserService.ValidateCredentials) na kontach z tabeli users.
[Collection(PostgresCollection.Name)]
public class LoginTests(PostgresFixture postgres)
{
    // Hasło tylko na potrzeby testów – baza istnieje w kontenerze przez czas jednego testu.
    private const string Password = "Test-haslo-123";

    [Fact]
    public async Task ValidateCredentials_CorrectPassword_ReturnsUser()
    {
        var database = await postgres.CreateDatabaseAsync();
        AddUser(database, "jan", Password);

        using var db = database.CreateContext();
        // Login porównywany bez względu na wielkość liter i spacje.
        var user = CreateUserService(db).ValidateCredentials(" Jan ", Password);

        Assert.NotNull(user);
        Assert.Equal("jan", user.Username);
    }

    [Fact]
    public async Task ValidateCredentials_WrongPassword_ReturnsNull()
    {
        var database = await postgres.CreateDatabaseAsync();
        AddUser(database, "jan", Password);

        using var db = database.CreateContext();
        Assert.Null(CreateUserService(db).ValidateCredentials("jan", "zle-haslo"));
    }

    [Fact]
    public async Task ValidateCredentials_InactiveAccount_ReturnsNull()
    {
        var database = await postgres.CreateDatabaseAsync();
        AddUser(database, "jan", Password, isActive: false);

        using var db = database.CreateContext();
        Assert.Null(CreateUserService(db).ValidateCredentials("jan", Password));
    }

    [Fact]
    public async Task ValidateCredentials_UnknownUser_ReturnsNull()
    {
        var database = await postgres.CreateDatabaseAsync();

        using var db = database.CreateContext();
        Assert.Null(CreateUserService(db).ValidateCredentials("nieznany", Password));
    }
}
