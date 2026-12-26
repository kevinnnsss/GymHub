using GymHub.Application.DTOs.CheckIns;

namespace GymHub.Application.Interfaces;

public interface IQrTokenStore
{
    Task StoreAsync(string token, Guid member, TimeSpan ttl);
    Task<Guid?> ConsumeAsync(string token);
}

public interface ICheckInRepository
{
    Task<CheckInResult> RecordAsync(Guid memberId, string fingerprint, DateTimeOffset now, CancellationToken ct);
}
