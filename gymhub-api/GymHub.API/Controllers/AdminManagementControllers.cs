using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using GymHub.Application.DTOs.Admin;
using GymHub.Application.Services;
using GymHub.Domain.Exceptions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GymHub.API.Controllers;

[ApiController]
[Authorize(Policy = "AdminPolicy")]
[Route("api/admin/trainers")]
public sealed class AdminTrainersController(IAdminManagementService adminService) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<AdminTrainerDto>>> GetAll(CancellationToken ct) =>
        Ok(await adminService.GetTrainersAsync(ct));

    [HttpPost]
    public async Task<ActionResult<AdminTrainerDto>> Create(
        [FromBody] CreateTrainerRequest request,
        CancellationToken ct)
    {
        var created = await adminService.CreateTrainerAsync(request, ct);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    [HttpPost("{id:guid}/update")]
    public async Task<ActionResult<AdminTrainerDto>> Update(
        Guid id,
        [FromBody] UpdateTrainerRequest request,
        CancellationToken ct) =>
        Ok(await adminService.UpdateTrainerAsync(id, request, ct));
}

[ApiController]
[Authorize(Policy = "AdminPolicy")]
[Route("api/admin/accounts")]
public sealed class AdminAccountsController(IAdminManagementService adminService) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<AdminAccountDto>>> GetAll(CancellationToken ct) =>
        Ok(await adminService.GetAccountsAsync(ct));

    [HttpPost]
    public async Task<ActionResult<AdminAccountDto>> Create(
        [FromBody] CreateAccountRequest request,
        CancellationToken ct)
    {
        var created = await adminService.CreateAccountAsync(request, ct);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    [HttpPost("{id:guid}/update")]
    public async Task<ActionResult<AdminAccountDto>> Update(
        Guid id,
        [FromBody] UpdateAccountRequest request,
        CancellationToken ct) =>
        Ok(await adminService.UpdateAccountAsync(id, GetCurrentAdminId(), request, ct));

    [HttpPost("{id:guid}/booking-lock")]
    public async Task<ActionResult<AdminAccountDto>> UpdateBookingLock(
        Guid id,
        [FromBody] UpdateBookingLockRequest request,
        CancellationToken ct) =>
        Ok(await adminService.UpdateBookingLockAsync(id, GetCurrentAdminId(), request, ct));

    [HttpPost("{id:guid}/reset-password")]
    public async Task<IActionResult> ResetPassword(
        Guid id,
        [FromBody] ResetPasswordRequest request,
        CancellationToken ct)
    {
        await adminService.ResetPasswordAsync(id, request, ct);
        return Ok(new { message = "Đã đặt lại mật khẩu thành công." });
    }

    private Guid GetCurrentAdminId()
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);
        return Guid.TryParse(raw, out var id)
            ? id
            : throw new UnauthorizedDomainException("Không xác định được tài khoản quản trị viên.");
    }
}
