using GymHub.Infrastructure.Security;

namespace GymHub.Tests.Security;

public sealed class Argon2PasswordHasherTests
{
    private readonly Argon2PasswordHasher _hasher = new();

    [Fact]
    public void Hash_GeneratesUniqueArgon2IdPhcFormat_AndVerifiesSuccessfully()
    {
        const string password = "GymHub@123";

        var hash1 = _hasher.Hash(password);
        var hash2 = _hasher.Hash(password);

        Assert.StartsWith("$argon2id$v=19$", hash1);
        Assert.NotEqual(hash1, hash2);
        Assert.True(_hasher.Verify(password, hash1));
        Assert.True(_hasher.Verify(password, hash2));
    }

    [Fact]
    public void Verify_ReturnsFalse_ForWrongPasswordOrMalformedHash()
    {
        var hash = _hasher.Hash("GymHub@123");

        Assert.False(_hasher.Verify("WrongPass123", hash));
        Assert.False(_hasher.Verify("GymHub@123", "not-a-valid-hash"));
        Assert.False(_hasher.Verify("", hash));
    }
}
