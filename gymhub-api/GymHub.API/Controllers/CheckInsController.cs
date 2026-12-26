using System.Security.Claims;
using GymHub.Application.DTOs.CheckIns;
using GymHub.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StackExchange.Redis;

namespace GymHub.API.Controllers;

[ApiController, Route("api")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class CheckInsController(CheckInService service) : ControllerBase
{
    private IActionResult Unavailable() => Problem(statusCode: 503,
        detail: "Dịch vụ QR tạm thời gián đoạn. Vui lòng tạo mã mới và thử lại.");

    [HttpGet("me/entry-qr"), Authorize(Policy = "MemberPolicy")]
    public async Task<IActionResult> Issue()
    {
        if (!Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var member)) return Unauthorized();
        try { return Ok(await service.IssueAsync(member)); }
        catch (RedisException) { return Unavailable(); }
    }

    [HttpPost("check-ins"), Authorize(Policy = "AdminPolicy")]
    public async Task<IActionResult> Scan(ScanRequest request, CancellationToken ct)
    {
        if (request.Token is not { Length: 64 } || !request.Token.All(Uri.IsHexDigit))
            return Problem(statusCode: 400, detail: "Mã QR không đúng định dạng.");
        try
        {
            var result = await service.ScanAsync(request.Token.ToUpperInvariant(), ct);
            if (result == null) return Problem(statusCode: 410, detail: "Mã QR đã hết hạn hoặc đã được sử dụng.");
            return StatusCode(result.AlreadyCheckedIn ? 200 : 201, result);
        }
        catch (RedisException) { return Unavailable(); }
    }
}
