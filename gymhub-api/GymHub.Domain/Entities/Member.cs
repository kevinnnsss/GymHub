using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using GymHub.Domain.Enums;

namespace GymHub.Domain.Entities;

[Table("members")]
public sealed class Member
{
    [Column("id")]
    public Guid Id { get; set; }

    [Column("full_name"), MaxLength(120)]
    public required string FullName { get; set; }

    [Column("email"), MaxLength(150)]
    public required string Email { get; set; }

    [Column("password_hash"), MaxLength(255)]
    public required string PasswordHash { get; set; }

    [Column("phone"), MaxLength(20)]
    public string? Phone { get; set; }

    [Column("role")]
    public UserRole Role { get; set; } = UserRole.Member;

    [Column("booking_locked_until")]
    public DateTimeOffset? BookingLockedUntil { get; set; }

    [Column("created_at")]
    public DateTimeOffset CreatedAt { get; set; }

    public bool CanBook(DateTimeOffset now) =>
        BookingLockedUntil is null || BookingLockedUntil <= now;

    public void LockBookingUntil(DateTimeOffset until) =>
        BookingLockedUntil = until;
}
