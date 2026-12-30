namespace GymHub.Application.DTOs.Admin;

public sealed record AdminTrainerDto(
    Guid Id,
    Guid MemberId,
    string FullName,
    string Email,
    string? Phone,
    string Slug,
    string? Specialty,
    string? Bio,
    int WeeklySessions);

public sealed record CreateTrainerRequest(
    string Mode,
    Guid? MemberId,
    string? FullName,
    string? Email,
    string? Phone,
    string? Password,
    string? Specialty,
    string? Slug,
    string? Bio);

public sealed record UpdateTrainerRequest(
    string FullName,
    string? Phone,
    string? Specialty,
    string? Slug,
    string? Bio);

public sealed record AdminAccountDto(
    Guid Id,
    string FullName,
    string Email,
    string? Phone,
    string Role,
    DateTimeOffset? BookingLockedUntil,
    DateTimeOffset CreatedAt,
    Guid? TrainerId,
    string? Specialty,
    string? Bio);

public sealed record CreateAccountRequest(
    string FullName,
    string Email,
    string? Phone,
    string Role,
    string Password,
    string? Specialty,
    string? Bio);

public sealed record UpdateAccountRequest(
    string FullName,
    string? Phone,
    string Role,
    string? Specialty,
    string? Bio);

public sealed record UpdateBookingLockRequest(
    bool Lock,
    int? Days);

public sealed record ResetPasswordRequest(
    string NewPassword);
