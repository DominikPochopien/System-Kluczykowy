using SystemKluczykowy.Api.Models;
using SystemKluczykowy.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace SystemKluczykowy.Api.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private readonly UserService _users;
    private readonly JwtService _jwt;

    public AuthController(UserService users, JwtService jwt)
    {
        _users = users;
        _jwt = jwt;
    }

    // Logowanie - zwraca użytkownika i token JWT.
    // Limit: 5 prób na minutę z jednego IP (polityka w Program.cs), potem 429.
    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitPolicies.Login)]
    public ActionResult<LoginResponse> Login([FromBody] LoginRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Username) || string.IsNullOrWhiteSpace(request.Password))
        {
            return BadRequest(new { message = "Podaj login i hasło." });
        }

        var user = _users.ValidateCredentials(request.Username, request.Password);
        if (user is null)
        {
            return Unauthorized(new { message = "Nieprawidłowy login lub hasło." });
        }

        var token = _jwt.GenerateToken(user);

        return Ok(new LoginResponse
        {
            Token = token,
            Username = user.Username,
            DisplayName = user.DisplayName,
            Role = user.Role.ToString(),
        });
    }
}
