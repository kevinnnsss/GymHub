namespace GymHub.Application.DTOs.CheckIns;

public sealed record EntryQr(string Token, DateTimeOffset ExpiresAt);
public sealed record ScanRequest(string Token);
public sealed record CheckInResult(string MemberName, bool BookingUpdated, string? ClassName,
    DateTimeOffset CheckedInAt, string Message, bool AlreadyCheckedIn = false);
