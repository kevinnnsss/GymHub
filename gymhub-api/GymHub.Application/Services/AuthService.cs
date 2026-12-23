using System.Net.Mail;
using GymHub.Application.DTOs.Auth;
using GymHub.Application.Interfaces;
using GymHub.Domain.Entities;
using GymHub.Domain.Enums;
using GymHub.Domain.Exceptions;

namespace GymHub.Application.Services;

public interface IAuthService
{
    Task<AuthResult> RegisterAsync(RegisterRequest request, CancellationToken ct = default);
    Task<AuthResult> LoginAsync(LoginRequest request, CancellationToken ct = default);
    Task<AuthResult> RefreshAsync(string? rawRefreshToken, CancellationToken ct = default);
    Task LogoutAsync(string? rawRefreshToken, CancellationToken ct = default);
    Task<UserDto> GetCurrentUserAsync(Guid memberId, CancellationToken ct = default);
}

public sealed class AuthService(
    IMemberRepository memberRepository,
    IRefreshTokenRepository refreshTokenRepository,
    IPasswordHasher passwordHasher,
    IJwtTokenGenerator jwtTokenGenerator,
    IUnitOfWork unitOfWork,
    TimeProvider? timeProvider = null) : IAuthService
{
    private readonly TimeProvider _clock = timeProvider ?? TimeProvider.System;

    public async Task<AuthResult> RegisterAsync(RegisterRequest request, CancellationToken ct = default)
    {
        var fullName = request.FullName?.Trim() ?? string.Empty;
        if (fullName.Length < 2)
        {
            throw new DomainException("Họ tên tối thiểu 2 ký tự.");
        }

        var email = NormalizeAndValidateEmail(request.Email);
        ValidatePassword(request.Password);

        if (await memberRepository.ExistsByEmailAsync(email, ct))
        {
            throw new ConflictException("Email này đã được đăng ký.");
        }

        var now = _clock.GetUtcNow();
        var member = new Member
        {
            Id = Guid.NewGuid(),
            FullName = fullName,
            Email = email,
            PasswordHash = passwordHasher.Hash(request.Password),
            Role = UserRole.Member,
            CreatedAt = now
        };

        await memberRepository.AddAsync(member, ct);
        return await IssueTokensAndSaveAsync(member, now, ct);
    }

    public async Task<AuthResult> LoginAsync(LoginRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrEmpty(request.Password))
        {
            throw new DomainException("Vui lòng nhập đầy đủ email và mật khẩu.");
        }

        var email = request.Email.Trim().ToLowerInvariant();
        var member = await memberRepository.GetByEmailAsync(email, ct);

        if (member is null || !passwordHasher.Verify(request.Password, member.PasswordHash))
        {
            throw new UnauthorizedDomainException("Email hoặc mật khẩu không chính xác.");
        }

        var now = _clock.GetUtcNow();
        return await IssueTokensAndSaveAsync(member, now, ct);
    }

    public async Task<AuthResult> RefreshAsync(string? rawRefreshToken, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(rawRefreshToken))
        {
            throw new UnauthorizedDomainException("Không tìm thấy phiên đăng nhập. Vui lòng đăng nhập lại.");
        }

        var now = _clock.GetUtcNow();
        var tokenHash = jwtTokenGenerator.HashRefreshToken(rawRefreshToken);
        var existing = await refreshTokenRepository.GetByTokenHashAsync(tokenHash, ct);

        if (existing is null)
        {
            throw new UnauthorizedDomainException("Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.");
        }

        // Phát hiện dùng lại refresh token đã bị thu hồi -> thu hồi toàn bộ phiên của hội viên
        if (existing.RevokedAt is not null)
        {
            await refreshTokenRepository.RevokeAllActiveByMemberAsync(existing.MemberId, now, ct);
            await unitOfWork.SaveChangesAsync(ct);
            throw new UnauthorizedDomainException("Phiên đăng nhập đã được thu hồi. Vui lòng đăng nhập lại.");
        }

        if (existing.ExpiresAt <= now)
        {
            existing.Revoke(now);
            await unitOfWork.SaveChangesAsync(ct);
            throw new UnauthorizedDomainException("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
        }

        var member = await memberRepository.GetByIdAsync(existing.MemberId, ct);
        if (member is null)
        {
            throw new UnauthorizedDomainException("Tài khoản không còn tồn tại.");
        }

        var newRefresh = jwtTokenGenerator.GenerateRefreshToken(now);
        existing.Revoke(now, newRefresh.TokenHash);

        await refreshTokenRepository.AddAsync(new RefreshToken
        {
            Id = Guid.NewGuid(),
            MemberId = member.Id,
            TokenHash = newRefresh.TokenHash,
            CreatedAt = now,
            ExpiresAt = newRefresh.ExpiresAt
        }, ct);

        var access = jwtTokenGenerator.GenerateAccessToken(member);
        await unitOfWork.SaveChangesAsync(ct);

        return new AuthResult(
            Response: new AuthResponse(access.Token, access.ExpiresInSeconds, UserDto.FromEntity(member)),
            RawRefreshToken: newRefresh.RawToken,
            RefreshTokenExpiresAt: newRefresh.ExpiresAt);
    }

    public async Task LogoutAsync(string? rawRefreshToken, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(rawRefreshToken))
        {
            return;
        }

        var tokenHash = jwtTokenGenerator.HashRefreshToken(rawRefreshToken);
        var existing = await refreshTokenRepository.GetByTokenHashAsync(tokenHash, ct);
        if (existing is not null && existing.RevokedAt is null)
        {
            existing.Revoke(_clock.GetUtcNow());
            await unitOfWork.SaveChangesAsync(ct);
        }
    }

    public async Task<UserDto> GetCurrentUserAsync(Guid memberId, CancellationToken ct = default)
    {
        var member = await memberRepository.GetByIdAsync(memberId, ct)
            ?? throw new UnauthorizedDomainException("Không tìm thấy thông tin người dùng.");
        return UserDto.FromEntity(member);
    }

    private async Task<AuthResult> IssueTokensAndSaveAsync(Member member, DateTimeOffset now, CancellationToken ct)
    {
        var access = jwtTokenGenerator.GenerateAccessToken(member);
        var refresh = jwtTokenGenerator.GenerateRefreshToken(now);

        await refreshTokenRepository.AddAsync(new RefreshToken
        {
            Id = Guid.NewGuid(),
            MemberId = member.Id,
            TokenHash = refresh.TokenHash,
            CreatedAt = now,
            ExpiresAt = refresh.ExpiresAt
        }, ct);

        await unitOfWork.SaveChangesAsync(ct);

        return new AuthResult(
            Response: new AuthResponse(access.Token, access.ExpiresInSeconds, UserDto.FromEntity(member)),
            RawRefreshToken: refresh.RawToken,
            RefreshTokenExpiresAt: refresh.ExpiresAt);
    }

    private static string NormalizeAndValidateEmail(string? rawEmail)
    {
        var trimmed = rawEmail?.Trim().ToLowerInvariant() ?? string.Empty;
        if (string.IsNullOrEmpty(trimmed) || !MailAddress.TryCreate(trimmed, out _))
        {
            throw new DomainException("Email không đúng định dạng.");
        }

        return trimmed;
    }

    private static void ValidatePassword(string? password)
    {
        if (string.IsNullOrEmpty(password) || password.Length < 6)
        {
            throw new DomainException("Mật khẩu tối thiểu 6 ký tự.");
        }
    }
}
