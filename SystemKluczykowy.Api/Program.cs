using SystemKluczykowy.Api;
using SystemKluczykowy.Api.Data;
using SystemKluczykowy.Api.Models;
using SystemKluczykowy.Api.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using System.Threading.RateLimiting;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
    })
    .ConfigureApiBehaviorOptions(options =>
    {
        // Błędy walidacji ([Required], [MaxLength]) → 400 w standardowym formacie
        // ValidationProblemDetails + pole "message", które frontend pokazuje użytkownikowi.
        options.InvalidModelStateResponseFactory = context =>
        {
            var problem = new ValidationProblemDetails(context.ModelState)
            {
                Status = StatusCodes.Status400BadRequest,
            };

            // Klucze "$..." i puste to błędy samego JSON-a (np. zły typ, brak treści) –
            // ich komunikaty są techniczne i po angielsku, więc zastępujemy je ogólnym.
            var malformedBody = context.ModelState.Any(e =>
                e.Value?.Errors.Count > 0 && (e.Key.Length == 0 || e.Key.StartsWith('$')));
            problem.Extensions["message"] = malformedBody
                ? "Nieprawidłowe dane żądania."
                : string.Join(" ", problem.Errors.SelectMany(e => e.Value).Distinct());

            return new BadRequestObjectResult(problem);
        };
    });
builder.Services.AddOpenApi();

// Nieobsłużony wyjątek → 500 jako ProblemDetails z polem "message".
// Szczegóły błędu (treść wyjątku) tylko w środowisku deweloperskim.
builder.Services.AddProblemDetails(options =>
{
    options.CustomizeProblemDetails = context =>
    {
        if (context.ProblemDetails.Status is not >= StatusCodes.Status500InternalServerError)
        {
            return;
        }

        context.ProblemDetails.Title = "Wystąpił błąd serwera.";
        context.ProblemDetails.Extensions["message"] = "Wystąpił błąd serwera.";
        context.ProblemDetails.Detail = builder.Environment.IsDevelopment()
            ? context.Exception?.ToString()
            : null;
    };
});

// Sekrety (JwtKey, connection string) NIE są w repo.
// Dev: dotnet user-secrets. Produkcja (.exe z publish): plik appsettings.Production.json obok .exe
// albo zmienne środowiskowe (Authentication__JwtKey itd.).
// Wzory: appsettings.Example.json, appsettings.Production.example.json.
var configurationProblems = StartupConfigurationCheck.FindProblems(builder.Configuration, builder.Environment);
if (configurationProblems.Count > 0)
{
    // Czytelny komunikat zamiast wyjątku ze stack trace – np. po dwukliku URUCHOM-APLIKACJE.bat.
    Console.OutputEncoding = Encoding.UTF8;
    Console.Error.WriteLine(StartupConfigurationCheck.FormatMessage(configurationProblems, builder.Environment));
    Environment.ExitCode = 1;
    return;
}

var authenticationSettings = new AuthenticationSettings();
builder.Configuration.GetSection("Authentication").Bind(authenticationSettings);

builder.Services.AddSingleton(authenticationSettings);
builder.Services.AddSingleton<JwtService>();

builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
}).AddJwtBearer(options =>
{
    options.RequireHttpsMetadata = false;
    options.SaveToken = true;
    options.MapInboundClaims = false;
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidIssuer = authenticationSettings.JwtIssuer,
        ValidAudience = authenticationSettings.JwtIssuer,
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(authenticationSettings.JwtKey)),
        ValidateIssuer = true,
        ValidateAudience = true,
        ValidateLifetime = true,
        ValidateIssuerSigningKey = true,
        RoleClaimType = ClaimTypes.Role,
        NameClaimType = ClaimTypes.Name,
        ClockSkew = TimeSpan.FromMinutes(1),
    };
});

builder.Services.AddAuthorization();

// Obecność sprawdzona wyżej (StartupConfigurationCheck).
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")!;

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(connectionString));

builder.Services.AddScoped<CarStore>();
builder.Services.AddScoped<UserService>();
// PBKDF2 z solą – PasswordHasher jest częścią frameworka ASP.NET Core.
builder.Services.AddSingleton<IPasswordHasher<User>, PasswordHasher<User>>();

// Limit prób logowania: 5 na minutę z jednego adresu IP.
// Adres IP bierzemy po UseForwardedHeaders, więc za proxy to adres klienta, a nie proxy.
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy(RateLimitPolicies.Login, httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 5,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
            }));
    options.OnRejected = async (context, cancellationToken) =>
    {
        context.HttpContext.Response.StatusCode = StatusCodes.Status429TooManyRequests;
        await context.HttpContext.Response.WriteAsJsonAsync(
            new { message = "Za dużo prób logowania. Spróbuj za minutę." },
            cancellationToken);
    };
});

// Nagłówki X-Forwarded-* czytamy TYLKO za reverse proxy (np. Render – etap 8): ForwardedHeaders:Enabled = true
// (zmienna środowiskowa ForwardedHeaders__Enabled=true). Bez proxy (.exe na komputerze w sieci Wi-Fi)
// zostaje wyłączone – inaczej każdy w sieci mógłby podać fałszywy X-Forwarded-For i obejść limit logowania.
var useForwardedHeaders = builder.Configuration.GetValue("ForwardedHeaders:Enabled", false);
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    // Ufamy tylko jednemu proxy przed aplikacją.
    options.ForwardLimit = 1;
    // UWAGA: czyszczenie KnownIPNetworks/KnownProxies (ufanie każdemu nadawcy nagłówków X-Forwarded-*)
    // jest OK tylko za proxy platformy (np. Render), gdzie aplikacja jest osiągalna wyłącznie przez to proxy
    // i nie znamy jego adresów IP. Na własnym serwerze wpisz tu IP reverse proxy, np.:
    // options.KnownProxies.Add(IPAddress.Parse("10.0.0.10"));
    options.KnownIPNetworks.Clear();
    options.KnownProxies.Clear();
});

var app = builder.Build();

// Musi być pierwsze – kolejne middleware (HTTPS, limit logowania) widzą prawdziwy adres i schemat klienta.
if (useForwardedHeaders)
{
    app.UseForwardedHeaders();
}

// Łapie nieobsłużone wyjątki z dalszej części potoku, loguje je i zwraca JSON
// (ProblemDetails skonfigurowane wyżej) zamiast strony błędu / stack trace.
app.UseExceptionHandler();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("Startup");
    try
    {
        DbInitializer.Initialize(
            db,
            app.Configuration,
            app.Environment,
            scope.ServiceProvider.GetRequiredService<IPasswordHasher<User>>(),
            logger);
    }
    catch (Exception ex)
    {
        logger.LogError(ex,
            "Nie udało się połączyć z PostgreSQL. Sprawdź ConnectionStrings:DefaultConnection i czy baza istnieje. {Where}",
            string.Join(" ", StartupConfigurationCheck.WhereToConfigure(app.Environment)));
        throw;
    }
}

if (!app.Environment.IsDevelopment())
{
    app.UseHsts();
}

var useHttpsRedirection = builder.Configuration.GetValue("UseHttpsRedirection", !app.Environment.IsDevelopment());
if (useHttpsRedirection)
{
    app.UseHttpsRedirection();
}

app.UseDefaultFiles();
app.MapStaticAssets();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseRateLimiter();

// Authentication musi być przed Authorization.
app.UseAuthentication();
app.UseAuthorization();

// Stan aplikacji dla hostingu i pingera (np. cron-job.org): 200 "ok", gdy baza odpowiada,
// inaczej 503. Bez logowania i bez szczegółów błędu w odpowiedzi. Wywołanie robi zapytanie
// do bazy, więc przy okazji nie pozwala uśpić darmowego projektu Supabase.
app.MapGet("/health", async (AppDbContext db, ILoggerFactory loggerFactory, CancellationToken cancellationToken) =>
{
    try
    {
        return await db.Database.CanConnectAsync(cancellationToken)
            ? Results.Text("ok")
            : Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
    }
    catch (Exception ex) when (!cancellationToken.IsCancellationRequested)
    {
        loggerFactory.CreateLogger("Health").LogWarning(ex, "Health check: brak połączenia z bazą.");
        return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
    }
}).AllowAnonymous();

app.MapControllers();
app.MapFallbackToFile("/index.html");

app.Run();
