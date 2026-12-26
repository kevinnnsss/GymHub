using System.Security.Cryptography;
using GymHub.Application.DTOs.CheckIns;
using GymHub.Application.Interfaces;

namespace GymHub.Application.Services;

public sealed class CheckInService(IQrTokenStore tokens, ICheckInRepository repository, TimeProvider clock)
{
    private static readonly TimeSpan Lifetime = TimeSpan.FromSeconds(60);

    public async Task<EntryQr> IssueAsync(Guid member)
    {
        var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
        var expires = clock.GetUtcNow() + Lifetime;
        await tokens.StoreAsync(token, member, Lifetime);
        return new(token, expires);
    }

    public async Task<CheckInResult?> ScanAsync(string token, CancellationToken ct)
    {
        var member = await tokens.ConsumeAsync(token);
        if (member is null) return null;
        var fingerprint = Convert.ToHexString(SHA256.HashData(Convert.FromHexString(token)));
        return await repository.RecordAsync(member.Value, fingerprint, clock.GetUtcNow(), ct);
    }
}
