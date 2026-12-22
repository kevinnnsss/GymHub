using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace GymHub.Domain.Entities;

[Table("refresh_tokens")]
public sealed class RefreshToken
{
    [Column("id")]
    public Guid Id { get; set; }

    [Column("member_id")]
    public Guid MemberId { get; set; }

    [Column("token_hash"), MaxLength(128)]
    public required string TokenHash { get; set; }

    [Column("expires_at")]
    public DateTimeOffset ExpiresAt { get; set; }

    [Column("created_at")]
    public DateTimeOffset CreatedAt { get; set; }

    [Column("revoked_at")]
    public DateTimeOffset? RevokedAt { get; set; }

    [Column("replaced_by_token_hash"), MaxLength(128)]
    public string? ReplacedByTokenHash { get; set; }

    public bool IsActive(DateTimeOffset now) =>
        RevokedAt is null && ExpiresAt > now;

    public void Revoke(DateTimeOffset now, string? replacedByTokenHash = null)
    {
        RevokedAt ??= now;
        if (replacedByTokenHash is not null)
        {
            ReplacedByTokenHash = replacedByTokenHash;
        }
    }
}
