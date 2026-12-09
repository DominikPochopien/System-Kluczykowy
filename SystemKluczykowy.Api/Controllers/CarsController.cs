using System.Security.Claims;
using SystemKluczykowy.Api.Models;
using SystemKluczykowy.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace SystemKluczykowy.Api.Controllers;

// API rejestru kluczy (CRUD, zabranie/zwrot, historia).
// Kody odpowiedzi: 400 – niepoprawne dane / operacja niedozwolona, 404 – brak rekordu,
// 409 – konflikt (klucz w użyciu albo równoczesna zmiana przez kogoś innego).
[ApiController]
[Route("api/cars")]
[Authorize]
[TypeFilter(typeof(ConcurrencyConflictFilter))]
public class CarsController : ControllerBase
{
    private readonly CarStore _cars;

    public CarsController(CarStore cars)
    {
        _cars = cars;
    }

    [HttpGet]
    [Authorize(Roles = "Admin")]
    public ActionResult<IEnumerable<CarDto>> GetAll() =>
        Ok(_cars.GetAll().Select(CarDto.FromEntity));

    [HttpGet("registry")]
    [Authorize(Roles = "Admin")]
    public ActionResult<IEnumerable<CarDto>> GetRegistry() =>
        Ok(_cars.GetRegistry().Select(CarDto.FromEntity));

    [HttpGet("by-qr/{code}")]
    public ActionResult<CarDto> GetByQr(string code)
    {
        var car = _cars.FindByQrCode(code);
        if (car is null)
        {
            return NotFound(new { message = "Nie znaleziono kluczyka." });
        }

        return Ok(ToDtoForCurrentUser(car));
    }

    [HttpPost]
    [Authorize(Roles = "Admin")]
    public ActionResult<CarDto> Create([FromBody] CarWriteRequest request) =>
        ToActionResult(_cars.Create(request),
            car => Created($"/api/cars/{car.Id}", CarDto.FromEntity(car)));

    // Para kluczy (oryginał + zapas) – oba zapisane w jednej transakcji albo żaden.
    [HttpPost("pair")]
    [Authorize(Roles = "Admin")]
    public ActionResult<IEnumerable<CarDto>> CreatePair([FromBody] CarPairRequest request) =>
        ToActionResult(_cars.CreatePair(request),
            cars => StatusCode(StatusCodes.Status201Created, cars.Select(CarDto.FromEntity).ToList()));

    [HttpPut("{id:int}")]
    [Authorize(Roles = "Admin")]
    public ActionResult<CarDto> Update(int id, [FromBody] CarWriteRequest request) =>
        ToActionResult(_cars.Update(id, request), car => Ok(CarDto.FromEntity(car)));

    [HttpPost("{id:int}/note")]
    [Authorize(Roles = "Admin")]
    public ActionResult<CarDto> UpdateNote(int id, [FromBody] CarNoteRequest? request) =>
        ToActionResult(_cars.UpdateNote(id, request?.Note), car => Ok(CarDto.FromEntity(car)));

    [HttpDelete("{id:int}")]
    [Authorize(Roles = "Admin")]
    public ActionResult Delete(int id) =>
        ToActionResult(_cars.Delete(id), _ => NoContent());

    [HttpPost("take")]
    public ActionResult<CarDto> Take([FromBody] CarActionRequest request) =>
        ToActionResult(_cars.Take(request.QrCode, GetLoginId(), request.Force, request.Note),
            car => Ok(ToDtoForCurrentUser(car)));

    [HttpPost("return")]
    public ActionResult<CarDto> Return([FromBody] CarActionRequest request) =>
        ToActionResult(_cars.Return(request.QrCode, GetLoginId()),
            car => Ok(ToDtoForCurrentUser(car)));

    // Użytkownik zawsze z tokena – nie da się podpisać cudzym loginem.
    [HttpPost("{id:int}/return")]
    [Authorize(Roles = "Admin")]
    public ActionResult<CarDto> ReturnById(int id) =>
        ToActionResult(_cars.ReturnById(id, GetLoginId()), car => Ok(CarDto.FromEntity(car)));

    [HttpPost("{id:int}/lost")]
    [Authorize(Roles = "Admin")]
    public ActionResult<CarDto> MarkLost(int id) =>
        ToActionResult(_cars.MarkLost(id, GetLoginId()), car => Ok(CarDto.FromEntity(car)));

    [HttpPost("{id:int}/found")]
    [Authorize(Roles = "Admin")]
    public ActionResult<CarDto> MarkFound(int id) =>
        ToActionResult(_cars.MarkFound(id, GetLoginId()), car => Ok(CarDto.FromEntity(car)));

    [HttpGet("{id:int}/history")]
    [Authorize(Roles = "Admin")]
    public ActionResult<IEnumerable<CarHistoryRecord>> GetHistory(int id) =>
        Ok(_cars.GetHistory(id));

    private string GetLoginId() =>
        User.FindFirstValue(ClaimTypes.Name) ??
        User.Identity?.Name ??
        "unknown";

    // Admin widzi wszystko; pracownik – tylko swoje dane (patrz CarDto.ForEmployee).
    private CarDto ToDtoForCurrentUser(Car car) =>
        User.IsInRole("Admin") ? CarDto.FromEntity(car) : CarDto.ForEmployee(car, GetLoginId());

    // Zamienia wynik CarStore na odpowiedź HTTP według rodzaju błędu.
    private ActionResult ToActionResult<T>(StoreResult<T> result, Func<T, ActionResult> onSuccess)
    {
        var body = new { message = result.Message };
        return result.Error switch
        {
            null => onSuccess(result.Value!),
            StoreError.NotFound => NotFound(body),
            StoreError.Conflict => Conflict(body),
            _ => BadRequest(body),
        };
    }
}
