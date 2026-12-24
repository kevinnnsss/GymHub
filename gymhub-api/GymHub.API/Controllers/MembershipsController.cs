using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using GymHub.Application.DTOs.Memberships;
using GymHub.Application.Services;
using GymHub.Domain.Exceptions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GymHub.API.Controllers;

[ApiController]
[Route("api")]
public sealed class MembershipsController(IMembershipService membershipService) : ControllerBase
{
    [AllowAnonymous]
    [HttpGet("membership-plans")]
    public async Task<ActionResult<IReadOnlyList<MembershipPlanDto>>> GetPlans(CancellationToken ct)
    {
        var plans = await membershipService.GetPlansAsync(ct);
        return Ok(plans);
    }

    [Authorize(Policy = "AdminPolicy")]
    [HttpPost("admin/membership-plans")]
    public async Task<ActionResult<MembershipPlanDto>> CreatePlan(
        [FromBody] CreateMembershipPlanRequest request,
        CancellationToken ct)
    {
        var created = await membershipService.CreatePlanAsync(request, ct);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    [Authorize(Policy = "MemberPolicy")]
    [HttpPost("memberships")]
    public async Task<ActionResult<MembershipDto>> Purchase(
        [FromBody] PurchaseMembershipRequest request,
        CancellationToken ct)
    {
        var memberId = GetAuthenticatedMemberId();
        var created = await membershipService.PurchaseAsync(memberId, request, ct);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    [Authorize(Policy = "MemberPolicy")]
    [HttpGet("me/memberships")]
    public async Task<ActionResult<IReadOnlyList<MembershipDto>>> GetMyMemberships(CancellationToken ct)
    {
        var memberId = GetAuthenticatedMemberId();
        var memberships = await membershipService.GetMemberMembershipsAsync(memberId, ct);
        return Ok(memberships);
    }

    [Authorize(Policy = "AdminPolicy")]
    [HttpGet("admin/memberships")]
    public async Task<ActionResult<IReadOnlyList<MembershipDto>>> GetAdminMemberships(
        [FromQuery] string? status,
        CancellationToken ct)
    {
        var memberships = await membershipService.GetAdminMembershipsAsync(status, ct);
        return Ok(memberships);
    }

    [Authorize(Policy = "AdminPolicy")]
    [HttpPost("memberships/{id:guid}/confirm-payment")]
    public async Task<ActionResult<MembershipDto>> ConfirmPayment(
        [FromRoute] Guid id,
        CancellationToken ct)
    {
        var confirmed = await membershipService.ConfirmPaymentAsync(id, ct);
        return Ok(confirmed);
    }

    private Guid GetAuthenticatedMemberId()
    {
        var sub = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);

        if (!Guid.TryParse(sub, out var memberId))
        {
            throw new UnauthorizedDomainException("Token xác thực không hợp lệ.");
        }

        return memberId;
    }
}
