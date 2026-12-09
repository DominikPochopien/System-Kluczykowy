using SystemKluczykowy.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace SystemKluczykowy.Api.Controllers;

// Informacje dla panelu admina potrzebne przy generowaniu etykiet QR.
[ApiController]
[Route("api/app")]
[Authorize(Roles = "Admin")]
public class AppInfoController : ControllerBase
{
    private readonly IConfiguration _configuration;

    public AppInfoController(IConfiguration configuration)
    {
        _configuration = configuration;
    }

    // Adres, pod który mają prowadzić kody QR:
    // - publicBaseUrl: stały adres z konfiguracji App:PublicBaseUrl (np. po ustawieniu stałego IP
    //   albo hostingu); pusty = frontend sam składa adres z IP komputera,
    // - lanAddresses: adresy IPv4 tego komputera w sieci lokalnej (pierwszy = karta z bramą domyślną).
    [HttpGet("public-url")]
    public ActionResult<PublicUrlDto> GetPublicUrl()
    {
        var configured = _configuration["App:PublicBaseUrl"]?.Trim().TrimEnd('/');
        return Ok(new PublicUrlDto(
            string.IsNullOrEmpty(configured) ? null : configured,
            LanAddresses.Find()));
    }
}

public record PublicUrlDto(string? PublicBaseUrl, IReadOnlyList<string> LanAddresses);
