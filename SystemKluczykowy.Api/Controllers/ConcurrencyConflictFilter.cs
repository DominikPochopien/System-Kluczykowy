using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;

namespace SystemKluczykowy.Api.Controllers;

// Zamienia DbUpdateConcurrencyException (ktoś w międzyczasie zmienił ten sam klucz –
// token xmin się nie zgadza) na 409 Conflict z czytelnym komunikatem.
public sealed class ConcurrencyConflictFilter : IExceptionFilter
{
    public const string Message = "Ktoś właśnie zmienił ten klucz. Odśwież i spróbuj ponownie.";

    private readonly ILogger<ConcurrencyConflictFilter> _logger;

    public ConcurrencyConflictFilter(ILogger<ConcurrencyConflictFilter> logger)
    {
        _logger = logger;
    }

    public void OnException(ExceptionContext context)
    {
        if (context.Exception is not DbUpdateConcurrencyException)
        {
            return;
        }

        _logger.LogWarning("Konflikt współbieżności: {Method} {Path}",
            context.HttpContext.Request.Method, context.HttpContext.Request.Path);

        context.Result = new ConflictObjectResult(new { message = Message });
        context.ExceptionHandled = true;
    }
}
