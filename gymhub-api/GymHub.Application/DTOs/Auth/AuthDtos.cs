using GymHub.Domain.Entities;

namespace GymHub.Application.DTOs.Auth;

public sealed record RegisterRequest(
    string FullName,
    string Email,
    string Password);

public sealed record LoginRequest(
    string Email,
    string Password);

public sealed record UserDto(
    string Id,
    string FullName,
    string Email,
    string Role,
    string? BookingLockedUntil)
{
    public static UserDto FromEntity(Member member) =>
        new(
            Id: member.Id.ToString(),
            FullName: member.FullName,
            Email: member.Email,
            Role: member.Role.ToString(),
            BookingLockedUntil: member.BookingLockedUntil?.ToString("O"));
}

public sealed record AuthResponse(
    string AccessToken,
    int ExpiresIn,
    UserDto User);

public sealed record AuthResult(
    AuthResponse Response,
    string RawRefreshToken,
    DateTimeOffset RefreshTokenExpiresAt);
