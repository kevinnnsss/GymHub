using GymHub.Domain.Entities;
using GymHub.Domain.Enums;
using GymHub.Domain.Exceptions;

namespace GymHub.Tests.Domain;

public sealed class DomainInvariantsTests
{
    [Fact]
    public void Member_CanBook_RespectsBookingLockedUntil()
    {
        var now = new DateTimeOffset(2026, 12, 23, 8, 0, 0, TimeSpan.Zero);
        var member = new Member
        {
            Id = Guid.NewGuid(),
            FullName = "Nguyễn Văn An",
            Email = "an@gymhub.vn",
            PasswordHash = "hash"
        };

        Assert.True(member.CanBook(now));

        member.LockBookingUntil(now.AddDays(7));
        Assert.False(member.CanBook(now.AddDays(3)));
        Assert.True(member.CanBook(now.AddDays(7)));
    }

    [Fact]
    public void Membership_Activate_TransitionsFromPendingPaymentToActive()
    {
        var membership = new Membership
        {
            Id = Guid.NewGuid(),
            MemberId = Guid.NewGuid(),
            PlanId = Guid.NewGuid(),
            FinalPrice = 500_000,
            Status = MembershipStatus.PendingPayment
        };

        membership.Activate(new DateOnly(2026, 12, 23), 30);

        Assert.Equal(MembershipStatus.Active, membership.Status);
        Assert.Equal(new DateOnly(2026, 12, 23), membership.StartDate);
        Assert.Equal(new DateOnly(2027, 1, 21), membership.EndDate);
        Assert.True(membership.IsValidOn(new DateOnly(2027, 1, 21)));
        Assert.False(membership.IsValidOn(new DateOnly(2027, 1, 22)));
        Assert.Throws<DomainException>(() => membership.Activate(new DateOnly(2026, 12, 23), 30));
    }
}
