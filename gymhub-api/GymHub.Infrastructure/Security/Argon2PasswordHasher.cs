using System.Security.Cryptography;
using System.Text;
using GymHub.Application.Interfaces;
using Konscious.Security.Cryptography;

namespace GymHub.Infrastructure.Security;

public sealed class Argon2PasswordHasher : IPasswordHasher
{
    private const int SaltSize = 16;
    private const int HashSize = 32;
    private const int DegreeOfParallelism = 2;
    private const int Iterations = 3;
    private const int MemorySizeKb = 19456; // 19 MiB (chuẩn khuyến nghị OWASP cho Argon2id)

    public string Hash(string password)
    {
        ArgumentException.ThrowIfNullOrEmpty(password);

        var salt = RandomNumberGenerator.GetBytes(SaltSize);
        var hash = ComputeArgon2Id(password, salt, MemorySizeKb, Iterations, DegreeOfParallelism, HashSize);

        return $"$argon2id$v=19$m={MemorySizeKb},t={Iterations},p={DegreeOfParallelism}${Convert.ToBase64String(salt)}${Convert.ToBase64String(hash)}";
    }

    public bool Verify(string password, string passwordHash)
    {
        if (string.IsNullOrEmpty(password) || string.IsNullOrWhiteSpace(passwordHash))
        {
            return false;
        }

        try
        {
            var parts = passwordHash.Split('$', StringSplitOptions.RemoveEmptyEntries);
            if (parts.Length != 5 || !string.Equals(parts[0], "argon2id", StringComparison.Ordinal))
            {
                return false;
            }

            var memoryKb = MemorySizeKb;
            var iterations = Iterations;
            var parallelism = DegreeOfParallelism;

            foreach (var kv in parts[2].Split(',', StringSplitOptions.RemoveEmptyEntries))
            {
                var pair = kv.Split('=');
                if (pair.Length != 2) continue;

                switch (pair[0])
                {
                    case "m" when int.TryParse(pair[1], out var m):
                        memoryKb = m;
                        break;
                    case "t" when int.TryParse(pair[1], out var t):
                        iterations = t;
                        break;
                    case "p" when int.TryParse(pair[1], out var p):
                        parallelism = p;
                        break;
                }
            }

            var salt = Convert.FromBase64String(parts[3]);
            var expectedHash = Convert.FromBase64String(parts[4]);
            var actualHash = ComputeArgon2Id(password, salt, memoryKb, iterations, parallelism, expectedHash.Length);

            return CryptographicOperations.FixedTimeEquals(actualHash, expectedHash);
        }
        catch
        {
            return false;
        }
    }

    private static byte[] ComputeArgon2Id(
        string password,
        byte[] salt,
        int memoryKb,
        int iterations,
        int parallelism,
        int hashLength)
    {
        using var argon2 = new Argon2id(Encoding.UTF8.GetBytes(password))
        {
            Salt = salt,
            MemorySize = memoryKb,
            Iterations = iterations,
            DegreeOfParallelism = parallelism
        };

        return argon2.GetBytes(hashLength);
    }
}
