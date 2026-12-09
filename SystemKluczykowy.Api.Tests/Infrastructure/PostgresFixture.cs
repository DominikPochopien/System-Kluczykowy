using SystemKluczykowy.Api.Data;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Testcontainers.PostgreSql;

namespace SystemKluczykowy.Api.Tests.Infrastructure;

// Jeden kontener PostgreSQL (Docker) na cały przebieg testów. Każdy test dostaje
// własną, świeżą bazę z zastosowanymi migracjami – testy nie widzą swoich danych.
public sealed class PostgresFixture : IAsyncLifetime
{
    private readonly PostgreSqlContainer _container = new PostgreSqlBuilder("postgres:17-alpine")
        .Build();

    public async ValueTask InitializeAsync() => await _container.StartAsync();

    public async ValueTask DisposeAsync() => await _container.DisposeAsync();

    // Tworzy nową bazę, uruchamia na niej Migrate() i zwraca jej connection string.
    public async Task<TestDatabase> CreateDatabaseAsync()
    {
        var name = $"test_{Guid.NewGuid():N}";

        await using (var admin = new NpgsqlConnection(_container.GetConnectionString()))
        {
            await admin.OpenAsync();
            await using var command = admin.CreateCommand();
            command.CommandText = $"CREATE DATABASE \"{name}\"";
            await command.ExecuteNonQueryAsync();
        }

        var connectionString = new NpgsqlConnectionStringBuilder(_container.GetConnectionString())
        {
            Database = name,
        }.ConnectionString;

        var database = new TestDatabase(connectionString);
        await using (var db = database.CreateContext())
        {
            await db.Database.MigrateAsync();
        }

        return database;
    }
}

// Świeża baza jednego testu. Każde CreateContext() to osobny DbContext (osobne połączenie),
// tak jak osobne żądania HTTP w aplikacji.
public sealed class TestDatabase(string connectionString)
{
    public string ConnectionString { get; } = connectionString;

    public AppDbContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseNpgsql(ConnectionString)
            .Options;
        return new AppDbContext(options);
    }
}

[CollectionDefinition(Name)]
public sealed class PostgresCollection : ICollectionFixture<PostgresFixture>
{
    public const string Name = "PostgreSQL";
}
