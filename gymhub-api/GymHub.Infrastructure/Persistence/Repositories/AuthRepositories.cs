using GymHub.Application.Interfaces;
using GymHub.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace GymHub.Infrastructure.Persistence.Repositories;

public sealed class MemberRepository(GymHubDbContext db) : IMemberRepository
{
    public async Task<IReadOnlyList<Member>> GetAllAsync(CancellationToken ct = default) =>
        await db.Members.AsNoTracking().OrderByDescending(m => m.CreatedAt).ToListAsync(ct);

    public Task<Member?> GetByEmailAsync(string normalizedEmail, CancellationToken ct = default) =>
        db.Members.FirstOrDefaultAsync(m => m.Email == normalizedEmail, ct);

    public Task<Member?> GetByIdAsync(Guid id, CancellationToken ct = default) =>
        db.Members.FirstOrDefaultAsync(m => m.Id == id, ct);

    public Task<bool> ExistsByEmailAsync(string normalizedEmail, CancellationToken ct = default) =>
        db.Members.AnyAsync(m => m.Email == normalizedEmail, ct);

    public Task AddAsync(Member member, CancellationToken ct = default) =>
        db.Members.AddAsync(member, ct).AsTask();
}

public sealed class RefreshTokenRepository(GymHubDbContext db) : IRefreshTokenRepository
{
    public Task<RefreshToken?> GetByTokenHashAsync(string tokenHash, CancellationToken ct = default) =>
        db.RefreshTokens.FirstOrDefaultAsync(t => t.TokenHash == tokenHash, ct);

    public Task AddAsync(RefreshToken refreshToken, CancellationToken ct = default) =>
        db.RefreshTokens.AddAsync(refreshToken, ct).AsTask();

    public async Task RevokeAllActiveByMemberAsync(Guid memberId, DateTimeOffset now, CancellationToken ct = default)
    {
        var activeTokens = await db.RefreshTokens
            .Where(t => t.MemberId == memberId && t.RevokedAt == null)
            .ToListAsync(ct);

        foreach (var token in activeTokens)
        {
            token.Revoke(now);
        }
    }
}
