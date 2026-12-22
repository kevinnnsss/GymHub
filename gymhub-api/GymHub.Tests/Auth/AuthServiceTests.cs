using GymHub.Application.DTOs.Auth;
using GymHub.Application.Interfaces;
using GymHub.Application.Services;
using GymHub.Domain.Entities;
using GymHub.Domain.Enums;
using GymHub.Domain.Exceptions;
using Moq;

namespace GymHub.Tests.Auth;

public sealed class AuthServiceTests
{
    private readonly Mock<IMemberRepository> _memberRepo = new();
    private readonly Mock<IRefreshTokenRepository> _refreshRepo = new();
    private readonly Mock<IPasswordHasher> _hasher = new();
    private readonly Mock<IJwtTokenGenerator> _jwtGen = new();
    private readonly Mock<IUnitOfWork> _uow = new();

    private AuthService CreateSut() =>
        new(_memberRepo.Object, _refreshRepo.Object, _hasher.Object, _jwtGen.Object, _uow.Object);

    [Fact]
    public async Task RegisterAsync_WithValidInput_AssignsMemberRoleAndReturnsTokens()
    {
        _memberRepo.Setup(r => r.ExistsByEmailAsync("an@gymhub.vn", It.IsAny<CancellationToken>()))
            .ReturnsAsync(false);
        _hasher.Setup(h => h.Hash("GymHub@123")).Returns("$argon2id$hashed");
        _jwtGen.Setup(j => j.GenerateAccessToken(It.IsAny<Member>()))
            .Returns(new AccessTokenResult("jwt-access-token", 900));
        _jwtGen.Setup(j => j.GenerateRefreshToken(It.IsAny<DateTimeOffset>()))
            .Returns(new RefreshTokenValue("raw-refresh", "hashed-refresh", DateTimeOffset.UtcNow.AddDays(7)));

        var sut = CreateSut();
        var result = await sut.RegisterAsync(new RegisterRequest("  Nguyễn Văn An ", "AN@GymHub.vn", "GymHub@123"));

        Assert.Equal("jwt-access-token", result.Response.AccessToken);
        Assert.Equal(900, result.Response.ExpiresIn);
        Assert.Equal("Member", result.Response.User.Role);
        Assert.Equal("an@gymhub.vn", result.Response.User.Email);
        Assert.Equal("Nguyễn Văn An", result.Response.User.FullName);
        Assert.Equal("raw-refresh", result.RawRefreshToken);

        _memberRepo.Verify(r => r.AddAsync(
            It.Is<Member>(m => m.Role == UserRole.Member && m.PasswordHash == "$argon2id$hashed"),
            It.IsAny<CancellationToken>()), Times.Once);
        _refreshRepo.Verify(r => r.AddAsync(
            It.Is<RefreshToken>(t => t.TokenHash == "hashed-refresh"),
            It.IsAny<CancellationToken>()), Times.Once);
        _uow.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task RegisterAsync_WhenEmailAlreadyExists_ThrowsConflictException()
    {
        _memberRepo.Setup(r => r.ExistsByEmailAsync("an@gymhub.vn", It.IsAny<CancellationToken>()))
            .ReturnsAsync(true);

        var sut = CreateSut();

        await Assert.ThrowsAsync<ConflictException>(() =>
            sut.RegisterAsync(new RegisterRequest("Nguyễn Văn An", "an@gymhub.vn", "GymHub@123")));
    }

    [Theory]
    [InlineData(UserRole.Member, "an.nguyen@gymhub.vn", "Member")]
    [InlineData(UserRole.Trainer, "huong@gymhub.vn", "Trainer")]
    [InlineData(UserRole.Admin, "admin@gymhub.vn", "Admin")]
    public async Task LoginAsync_AllowsAllThreeRolesToSignIn_AndReturnsExactRoleName(
        UserRole role,
        string email,
        string expectedRoleString)
    {
        var member = new Member
        {
            Id = Guid.NewGuid(),
            FullName = $"Test {expectedRoleString}",
            Email = email,
            PasswordHash = "$argon2id$stored",
            Role = role,
            CreatedAt = DateTimeOffset.UtcNow
        };

        _memberRepo.Setup(r => r.GetByEmailAsync(email, It.IsAny<CancellationToken>()))
            .ReturnsAsync(member);
        _hasher.Setup(h => h.Verify("GymHub@123", "$argon2id$stored")).Returns(true);
        _jwtGen.Setup(j => j.GenerateAccessToken(member))
            .Returns(new AccessTokenResult($"jwt-{expectedRoleString}", 900));
        _jwtGen.Setup(j => j.GenerateRefreshToken(It.IsAny<DateTimeOffset>()))
            .Returns(new RefreshTokenValue("raw-rt", "hash-rt", DateTimeOffset.UtcNow.AddDays(7)));

        var sut = CreateSut();
        var result = await sut.LoginAsync(new LoginRequest(email, "GymHub@123"));

        Assert.Equal(expectedRoleString, result.Response.User.Role);
        Assert.Equal(member.Id.ToString(), result.Response.User.Id);
        Assert.Equal($"jwt-{expectedRoleString}", result.Response.AccessToken);
    }

    [Fact]
    public async Task LoginAsync_WithWrongPassword_ThrowsUnauthorizedDomainException()
    {
        var member = new Member
        {
            Id = Guid.NewGuid(),
            FullName = "Nguyễn Văn An",
            Email = "an.nguyen@gymhub.vn",
            PasswordHash = "$argon2id$stored",
            Role = UserRole.Member,
            CreatedAt = DateTimeOffset.UtcNow
        };

        _memberRepo.Setup(r => r.GetByEmailAsync("an.nguyen@gymhub.vn", It.IsAny<CancellationToken>()))
            .ReturnsAsync(member);
        _hasher.Setup(h => h.Verify("WrongPass", "$argon2id$stored")).Returns(false);

        var sut = CreateSut();

        await Assert.ThrowsAsync<UnauthorizedDomainException>(() =>
            sut.LoginAsync(new LoginRequest("an.nguyen@gymhub.vn", "WrongPass")));
    }

    [Fact]
    public async Task RefreshAsync_WithValidToken_RotatesTokenAndRevokesPrevious()
    {
        var memberId = Guid.NewGuid();
        var oldToken = new RefreshToken
        {
            Id = Guid.NewGuid(),
            MemberId = memberId,
            TokenHash = "old-hash",
            CreatedAt = DateTimeOffset.UtcNow.AddMinutes(-15),
            ExpiresAt = DateTimeOffset.UtcNow.AddDays(7)
        };
        var member = new Member
        {
            Id = memberId,
            FullName = "HLV Mai Hương",
            Email = "huong@gymhub.vn",
            PasswordHash = "$argon2id$stored",
            Role = UserRole.Trainer,
            CreatedAt = DateTimeOffset.UtcNow
        };

        _jwtGen.Setup(j => j.HashRefreshToken("old-raw")).Returns("old-hash");
        _refreshRepo.Setup(r => r.GetByTokenHashAsync("old-hash", It.IsAny<CancellationToken>()))
            .ReturnsAsync(oldToken);
        _memberRepo.Setup(r => r.GetByIdAsync(memberId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(member);
        _jwtGen.Setup(j => j.GenerateRefreshToken(It.IsAny<DateTimeOffset>()))
            .Returns(new RefreshTokenValue("new-raw", "new-hash", DateTimeOffset.UtcNow.AddDays(7)));
        _jwtGen.Setup(j => j.GenerateAccessToken(member))
            .Returns(new AccessTokenResult("new-jwt", 900));

        var sut = CreateSut();
        var result = await sut.RefreshAsync("old-raw");

        Assert.Equal("new-jwt", result.Response.AccessToken);
        Assert.Equal("new-raw", result.RawRefreshToken);
        Assert.NotNull(oldToken.RevokedAt);
        Assert.Equal("new-hash", oldToken.ReplacedByTokenHash);
        _refreshRepo.Verify(r => r.AddAsync(
            It.Is<RefreshToken>(t => t.TokenHash == "new-hash" && t.MemberId == memberId),
            It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task RefreshAsync_WhenReusingRevokedToken_RevokesAllActiveTokensAndThrows401()
    {
        var memberId = Guid.NewGuid();
        var revokedToken = new RefreshToken
        {
            Id = Guid.NewGuid(),
            MemberId = memberId,
            TokenHash = "reused-hash",
            CreatedAt = DateTimeOffset.UtcNow.AddHours(-1),
            ExpiresAt = DateTimeOffset.UtcNow.AddDays(6),
            RevokedAt = DateTimeOffset.UtcNow.AddMinutes(-5)
        };

        _jwtGen.Setup(j => j.HashRefreshToken("reused-raw")).Returns("reused-hash");
        _refreshRepo.Setup(r => r.GetByTokenHashAsync("reused-hash", It.IsAny<CancellationToken>()))
            .ReturnsAsync(revokedToken);

        var sut = CreateSut();

        await Assert.ThrowsAsync<UnauthorizedDomainException>(() => sut.RefreshAsync("reused-raw"));
        _refreshRepo.Verify(
            r => r.RevokeAllActiveByMemberAsync(memberId, It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()),
            Times.Once);
    }
}
