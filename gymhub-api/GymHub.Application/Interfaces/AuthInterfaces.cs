using GymHub.Domain.Entities;

namespace GymHub.Application.Interfaces;

public interface IPasswordHasher
{
    string Hash(string password);
    bool Verify(string password, string passwordHash);
}

public sealed record AccessTokenResult(string Token, int ExpiresInSeconds);

public sealed record RefreshTokenValue(string RawToken, string TokenHash, DateTimeOffset ExpiresAt);

public interface IJwtTokenGenerator
{
    AccessTokenResult GenerateAccessToken(Member member);
    RefreshTokenValue GenerateRefreshToken(DateTimeOffset now);
    string HashRefreshToken(string rawToken);
}

public interface IMemberRepository
{
    Task<IReadOnlyList<Member>> GetAllAsync(CancellationToken ct = default);
    Task<Member?> GetByEmailAsync(string normalizedEmail, CancellationToken ct = default);
    Task<Member?> GetByIdAsync(Guid id, CancellationToken ct = default);
    Task<bool> ExistsByEmailAsync(string normalizedEmail, CancellationToken ct = default);
    Task AddAsync(Member member, CancellationToken ct = default);
}

public interface IRefreshTokenRepository
{
    Task<RefreshToken?> GetByTokenHashAsync(string tokenHash, CancellationToken ct = default);
    Task AddAsync(RefreshToken refreshToken, CancellationToken ct = default);
    Task RevokeAllActiveByMemberAsync(Guid memberId, DateTimeOffset now, CancellationToken ct = default);
}

public interface IUnitOfWork
{
    Task<int> SaveChangesAsync(CancellationToken ct = default);
}
