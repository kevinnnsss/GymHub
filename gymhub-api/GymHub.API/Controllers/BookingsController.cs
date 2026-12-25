using System.Security.Claims;
using GymHub.Domain.Exceptions;
using GymHub.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;

namespace GymHub.API.Controllers;

public sealed record BookRequest(bool JoinWaitlist = false);

[ApiController]
[Route("api")]
public sealed class BookingsController(BookingService bookings, SessionQueries queries) : ControllerBase
{
    private Guid Actor => Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id)
        ? id : throw new UnauthorizedDomainException("Token xác thực không hợp lệ.");

    [HttpPost("sessions/{id:guid}/bookings"), Authorize(Policy = "MemberPolicy")]
    public async Task<IActionResult> Book(Guid id,
        [FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)] BookRequest? request, CancellationToken ct) =>
        StatusCode(201, await bookings.Book(Actor, id, request?.JoinWaitlist == true, ct));

    [HttpGet("me/bookings"), Authorize(Policy = "MemberPolicy")]
    public async Task<IActionResult> History(CancellationToken ct) => Ok(await queries.History(Actor, ct));

    [HttpPost("bookings/{id:guid}/cancel"), Authorize(Policy = "MemberPolicy")]
    public async Task<IActionResult> Cancel(Guid id, CancellationToken ct) =>
        Ok(await bookings.Cancel(Actor, id, ct));

    [HttpPost("sessions/{id:guid}/complete"), Authorize(Policy = "TrainerPolicy")]
    public async Task<IActionResult> Complete(Guid id, CancellationToken ct)
    {
        await bookings.Complete(Actor, id, ct);
        return Ok((await queries.List(Actor, null, null, null, null, id, ct)).Single());
    }

    [AllowAnonymous, HttpGet("sessions")]
    public async Task<IActionResult> Sessions(string? trainer, string? type, DateTimeOffset? from,
        DateTimeOffset? to, CancellationToken ct)
    {
        Guid? trainerMember = null;
        if (trainer == "me")
        {
            if (User.Identity?.IsAuthenticated != true) return Unauthorized();
            if (!User.IsInRole("Trainer")) return Forbid();
            trainerMember = Actor;
            trainer = null;
        }
        var items = await queries.List(trainerMember, trainer, type, from, to, null, ct);
        return Ok(new { items, totalCount = items.Count });
    }

    [AllowAnonymous, HttpGet("class-types")]
    public async Task<IActionResult> ClassTypes(CancellationToken ct) => Ok(await queries.ClassTypes(null, ct));

    [AllowAnonymous, HttpGet("class-types/{slug}")]
    public async Task<IActionResult> ClassType(string slug, CancellationToken ct) =>
        Ok((await queries.ClassTypes(slug, ct)).SingleOrDefault()
            ?? throw new NotFoundDomainException("Không tìm thấy loại lớp."));
}

