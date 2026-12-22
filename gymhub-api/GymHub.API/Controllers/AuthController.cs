using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using GymHub.Application.DTOs.Auth;
using GymHub.Application.Services;
using GymHub.Domain.Exceptions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace GymHub.API.Controllers;

[ApiController]
[Route("api/auth")]
public sealed class AuthController(IAuthService authService) : ControllerBase
{
    public const string RefreshTokenCookieName = "refreshToken";

    [HttpPost("register")]
    public async Task<ActionResult<AuthResponse>> Register(
        [FromBody] RegisterRequest request,
        CancellationToken ct)
    {
        var result = await authService.RegisterAsync(request, ct);
        AppendRefreshCookie(result.RawRefreshToken, result.RefreshTokenExpiresAt);
        return StatusCode(StatusCodes.Status201Created, result.Response);
    }

    [HttpPost("login")]
    [EnableRateLimiting("auth-login")]
    public async Task<ActionResult<AuthResponse>> Login(
        [FromBody] LoginRequest request,
        CancellationToken ct)
    {
        var result = await authService.LoginAsync(request, ct);
        AppendRefreshCookie(result.RawRefreshToken, result.RefreshTokenExpiresAt);
        return Ok(result.Response);
    }

    [HttpPost("refresh")]
    public async Task<ActionResult<AuthResponse>> Refresh(CancellationToken ct)
    {
        var rawRefreshToken = Request.Cookies[RefreshTokenCookieName];
        try
        {
            var result = await authService.RefreshAsync(rawRefreshToken, ct);
            AppendRefreshCookie(result.RawRefreshToken, result.RefreshTokenExpiresAt);
            return Ok(result.Response);
        }
        catch (UnauthorizedDomainException)
        {
            ClearRefreshCookie();
            throw;
        }
    }

    [HttpPost("logout")]
    public async Task<IActionResult> Logout(CancellationToken ct)
    {
        var rawRefreshToken = Request.Cookies[RefreshTokenCookieName];
        await authService.LogoutAsync(rawRefreshToken, ct);
        ClearRefreshCookie();
        return Ok(new { message = "Đã đăng xuất thành công." });
    }

    [Authorize]
    [HttpGet("me")]
    public async Task<ActionResult<UserDto>> Me(CancellationToken ct)
    {
        var sub = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);

        if (!Guid.TryParse(sub, out var memberId))
        {
            throw new UnauthorizedDomainException("Token xác thực không hợp lệ.");
        }

        var user = await authService.GetCurrentUserAsync(memberId, ct);
        return Ok(user);
    }

    private void AppendRefreshCookie(string rawToken, DateTimeOffset expiresAt)
    {
        Response.Cookies.Append(RefreshTokenCookieName, rawToken, new CookieOptions
        {
            HttpOnly = true,
            Secure = Request.IsHttps,
            SameSite = SameSiteMode.Lax,
            Path = "/api/auth",
            Expires = expiresAt
        });
    }

    private void ClearRefreshCookie()
    {
        Response.Cookies.Delete(RefreshTokenCookieName, new CookieOptions
        {
            HttpOnly = true,
            Secure = Request.IsHttps,
            SameSite = SameSiteMode.Lax,
            Path = "/api/auth"
        });
    }
}
