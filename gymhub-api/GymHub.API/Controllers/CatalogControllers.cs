using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using GymHub.Application.DTOs.Catalog;
using GymHub.Application.Services;
using GymHub.Domain.Enums;
using GymHub.Domain.Exceptions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GymHub.API.Controllers;

[ApiController]
[Route("api/class-types")]
public sealed class ClassTypesController(ICatalogService catalogService) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<ClassTypeDto>>> GetAll(CancellationToken ct) =>
        Ok(await catalogService.GetClassTypesAsync(ct));

    [HttpGet("{slug}")]
    public async Task<ActionResult<ClassTypeDto>> GetBySlug(string slug, CancellationToken ct) =>
        Ok(await catalogService.GetClassTypeBySlugAsync(slug, ct));
}

[ApiController]
[Route("api/trainers")]
public sealed class TrainersController(ICatalogService catalogService) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<TrainerDto>>> GetAll(CancellationToken ct) =>
        Ok(await catalogService.GetTrainersAsync(ct));
}

[ApiController]
[Route("api/sessions")]
public sealed class SessionsController(ICatalogService catalogService) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<SessionListResponseDto>> GetSessions(
        [FromQuery] DateTimeOffset? from,
        [FromQuery] DateTimeOffset? to,
        [FromQuery] string? type,
        [FromQuery] string? trainer,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken ct = default)
    {
        var currentMemberId = TryGetCurrentMemberId();
        var filter = new SessionFilterQuery(from, to, type, trainer, page, pageSize);
        return Ok(await catalogService.GetSessionsAsync(filter, currentMemberId, ct));
    }

    [Authorize(Roles = $"{nameof(UserRole.Trainer)},{nameof(UserRole.Admin)}")]
    [HttpPost("{id:guid}/complete")]
    public async Task<ActionResult<ClassSessionDto>> CompleteSession(Guid id, CancellationToken ct)
    {
        var memberId = TryGetCurrentMemberId()
            ?? throw new UnauthorizedDomainException("Token không hợp lệ.");
        var isAdmin = User.IsInRole(nameof(UserRole.Admin));
        return Ok(await catalogService.CompleteSessionAsync(id, memberId, isAdmin, ct));
    }

    private Guid? TryGetCurrentMemberId()
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);
        return Guid.TryParse(raw, out var id) ? id : null;
    }
}

[ApiController]
[Authorize(Policy = "AdminPolicy")]
[Route("api/admin/sessions")]
public sealed class AdminSessionsController(ICatalogService catalogService) : ControllerBase
{
    [HttpPost]
    public async Task<ActionResult<ClassSessionDto>> Create(
        [FromBody] UpsertSessionRequest request,
        CancellationToken ct)
    {
        var created = await catalogService.CreateSessionAsync(request, ct);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    [HttpPost("{id:guid}/update")]
    public async Task<ActionResult<ClassSessionDto>> Update(
        Guid id,
        [FromBody] UpsertSessionRequest request,
        CancellationToken ct)
    {
        var updated = await catalogService.UpdateSessionAsync(id, request, ct);
        return Ok(updated);
    }
}
