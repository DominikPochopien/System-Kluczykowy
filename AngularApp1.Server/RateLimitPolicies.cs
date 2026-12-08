namespace AngularApp1.Server;


// Nazwy polityk limitowania zapytań (rejestrowane w Program.cs, używane w [EnableRateLimiting]).
public static class RateLimitPolicies
{
    public const string Login = "login";
}
