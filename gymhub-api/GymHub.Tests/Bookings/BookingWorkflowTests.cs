using GymHub.Application.Interfaces;
using GymHub.Domain.Entities;
using GymHub.Domain.Enums;
using GymHub.Domain.Exceptions;
using GymHub.Infrastructure.Persistence;
using GymHub.Infrastructure.Persistence.Repositories;
using Microsoft.EntityFrameworkCore;
using Moq;
using Npgsql;

namespace GymHub.Tests.Bookings;

public sealed class PostgresFactAttribute : FactAttribute
{
    public PostgresFactAttribute()
    {
        if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("GYMHUB_TEST_POSTGRES")))
            Skip = "Set GYMHUB_TEST_POSTGRES to run against a PostgreSQL server with CREATEDB permission.";
    }
}

public sealed class BookingWorkflowTests : IAsyncLifetime
{
    private sealed class TestClock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = DateTimeOffset.Parse("2026-12-24T00:00:00Z");
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private readonly TestClock clock = new();
    private string connection = "";
    private static Guid Id(int n) => new($"00000000-0000-0000-0000-{n:D12}");
    private GymHubDbContext Open()
    {
        var options = new DbContextOptionsBuilder<GymHubDbContext>();
        GymHubDbContextConfiguration.ConfigureNpgsql(options, connection);
        return new(options.Options);
    }

    public async Task InitializeAsync()
    {
        var builder = new NpgsqlConnectionStringBuilder(Environment.GetEnvironmentVariable("GYMHUB_TEST_POSTGRES"))
        { Database = "gymhub_test_" + Guid.NewGuid().ToString("N"), Pooling = false };
        connection = builder.ConnectionString;
        await using var db = Open();
        await db.Database.MigrateAsync();
        var hash = new Mock<IPasswordHasher>();
        hash.Setup(h => h.Hash(It.IsAny<string>())).Returns("test");
        await GymHubDataSeeder.SeedAsync(db, hash.Object);
        await db.Memberships.Where(m => m.MemberId == Id(101) || m.MemberId == Id(102))
            .ExecuteUpdateAsync(u => u.SetProperty(m => m.Status, MembershipStatus.Active)
                .SetProperty(m => m.StartDate, new DateOnly(2026, 12, 1))
                .SetProperty(m => m.EndDate, new DateOnly(2027, 1, 31)));
        await db.ClassSessions.Where(s => s.Id == Id(601)).ExecuteUpdateAsync(u => u.SetProperty(s => s.Capacity, 1));
    }

    public async Task DisposeAsync()
    {
        await using var db = Open();
        await db.Database.EnsureDeletedAsync();
    }

    private async Task<BookingResult> Book(int member, int session = 601, bool wait = false)
    {
        await using var db = Open();
        return await new BookingService(db, clock).Book(Id(member), Id(session), wait, default);
    }

    private async Task<BookingResult> Cancel(int member, Guid booking)
    {
        await using var db = Open();
        return await new BookingService(db, clock).Cancel(Id(member), booking, default);
    }

    private async Task Complete(int trainer = 106)
    {
        await using var db = Open();
        await new BookingService(db, clock).Complete(Id(trainer), Id(601), default);
    }

    [PostgresFact]
    public async Task CheckIn_accepts_exact_boundaries_and_ignores_cancelled_bookings()
    {
        var first = await Book(101);
        await Cancel(101, first.BookingId);
        await using var db = Open();
        var start = await db.ClassSessions.Where(s => s.Id == Id(601)).Select(s => s.StartsAt).SingleAsync();
        var repo = new CheckInRepository(db);
        Assert.False((await repo.RecordAsync(Id(101), "cancelled", start, default)).BookingUpdated);
        await db.ClassSessions.Where(s => s.Id == Id(601)).ExecuteUpdateAsync(u => u.SetProperty(s => s.Capacity, 2));
        await Book(102);
        Assert.True((await repo.RecordAsync(Id(102), "early", start.AddMinutes(-15), default)).BookingUpdated);
        Assert.True((await repo.RecordAsync(Id(102), "again", start, default)).AlreadyCheckedIn);
        await Book(101, 602);
        var next = await db.ClassSessions.Where(s => s.Id == Id(602)).Select(s => s.StartsAt).SingleAsync();
        Assert.True((await repo.RecordAsync(Id(101), "late", next.AddMinutes(15), default)).BookingUpdated);
    }

    [PostgresFact]
    public async Task CheckIn_includes_both_boundaries_and_keeps_waitlist_occupied()
    {
        await Book(101);
        await Book(102, wait: true);
        await using var db = Open();
        var start = await db.ClassSessions.Where(s => s.Id == Id(601)).Select(s => s.StartsAt).SingleAsync();
        await db.Members.Where(m => m.Id == Id(101)).ExecuteUpdateAsync(u =>
            u.SetProperty(m => m.BookingLockedUntil, start.AddDays(1)));
        var repo = new CheckInRepository(db);
        foreach (var minute in new[] { -16, 16 })
            Assert.False((await repo.RecordAsync(Id(101), "outside" + minute, start.AddMinutes(minute), default)).BookingUpdated);
        Assert.False((await repo.RecordAsync(Id(102), "wait", start, default)).BookingUpdated);
        async Task<bool> Attempt(int minute)
        {
            await using var other = Open();
            return (await new CheckInRepository(other).RecordAsync(Id(101), "inside" + minute,
                start.AddMinutes(minute), default)).BookingUpdated;
        }
        var results = await Task.WhenAll(Attempt(-15), Attempt(15));
        Assert.Single(results, updated => updated);
        Assert.Equal(3, await db.CheckIns.CountAsync(c => c.BookingId == null));
        Assert.Equal(1, await db.CheckIns.CountAsync(c => c.BookingId != null));
        Assert.Equal(BookingStatus.Waitlisted, (await db.Bookings.SingleAsync(b => b.MemberId == Id(102)
            && b.SessionId == Id(601))).Status);
        await db.Memberships.Where(m => m.MemberId == Id(101)).ExecuteUpdateAsync(u =>
            u.SetProperty(m => m.EndDate, new DateOnly(2026, 12, 2)));
        await Assert.ThrowsAsync<ForbiddenDomainException>(() => repo.RecordAsync(Id(101), "expired", start, default));
    }

    [PostgresFact]
    public async Task Concurrent_last_seat_and_waitlist_consent()
    {
        async Task<bool> Attempt(int member)
        {
            try { await Book(member); return true; }
            catch (SessionFullException) { return false; }
        }
        var results = await Task.WhenAll(Attempt(101), Attempt(102));
        Assert.Single(results, won => won);
        var loser = results[0] ? 102 : 101;
        var waiting = await Book(loser, wait: true);
        Assert.Equal("Waitlisted", waiting.Status);
        await using var db = Open();
        Assert.Equal(1, await db.Bookings.CountAsync(b => b.Status == BookingStatus.Booked));
        var queries = new SessionQueries(db);
        Assert.Equal(waiting.BookingId, Assert.Single(await queries.History(Id(loser), default)).BookingId);
        Assert.Null(Assert.Single(await queries.List(null, null, null, null, null, Id(601), default)).Roster);
        Assert.Equal(2, Assert.Single(await queries.List(Id(106), null, null, null, null, Id(601), default)).Roster!.Count);
        await Cancel(loser, waiting.BookingId);
        await Assert.ThrowsAsync<SessionFullException>(() => Book(loser));
    }

    [PostgresFact]
    public async Task Cancellation_boundary_retry_owner_and_rebooking_history()
    {
        var first = await Book(101);
        await Assert.ThrowsAsync<ConflictException>(() => Book(101));
        await Assert.ThrowsAsync<NotFoundDomainException>(() => Cancel(102, first.BookingId));
        clock.Now = DateTimeOffset.Parse("2026-12-24T06:31:00Z");
        await Assert.ThrowsAsync<DomainException>(() => Cancel(101, first.BookingId));
        await Assert.ThrowsAsync<SessionFullException>(() => Book(102));
        clock.Now = clock.Now.AddMinutes(-1);
        Assert.Equal("Cancelled", (await Cancel(101, first.BookingId)).Status);
        var next = await Book(101);
        await Cancel(101, first.BookingId);
        Assert.NotEqual(first.BookingId, next.BookingId);
        await Assert.ThrowsAsync<SessionFullException>(() => Book(102));
    }

    [PostgresFact]
    public async Task Membership_uses_Vietnam_session_date_and_overlap_allows_touching_intervals()
    {
        await using var db = Open();
        await Book(101);
        var yoga = await db.ClassSessions.SingleAsync(s => s.Id == Id(601));
        var other = await db.ClassSessions.SingleAsync(s => s.Id == Id(602));
        other.StartsAt = yoga.StartsAt.AddMinutes(30);
        other.EndsAt = other.StartsAt.AddHours(1);
        await db.SaveChangesAsync();
        await Assert.ThrowsAsync<ConflictException>(() => Book(101, 602));
        other.StartsAt = yoga.EndsAt;
        other.EndsAt = other.StartsAt.AddHours(1);
        await db.SaveChangesAsync();
        Assert.Equal("Booked", (await Book(101, 602)).Status);
        other.StartsAt = DateTimeOffset.Parse("2027-01-31T18:00:00Z");
        other.EndsAt = other.StartsAt.AddHours(1);
        await db.SaveChangesAsync();
        await Assert.ThrowsAsync<ForbiddenDomainException>(() => Book(102, 602));
        Assert.False(await db.Bookings.AnyAsync(b => b.MemberId == Id(102)));
    }

    [PostgresFact]
    public async Task Third_absence_locks_seven_days_and_completion_is_idempotent()
    {
        await Book(101);
        await Assert.ThrowsAsync<DomainException>(() => Complete());
        await using var db = Open();
        var yoga = await db.ClassSessions.SingleAsync(s => s.Id == Id(601));
        clock.Now = yoga.EndsAt;
        foreach (var daysAgo in new[] { 1, 12, 31 })
        {
            var prior = new ClassSession { Id = Guid.NewGuid(), ClassTypeId = yoga.ClassTypeId,
                TrainerId = yoga.TrainerId, RoomName = "Yoga", Capacity = 1,
                StartsAt = yoga.StartsAt.AddDays(-daysAgo), EndsAt = yoga.EndsAt.AddDays(-daysAgo) };
            db.ClassSessions.Add(prior);
            db.Bookings.Add(new Booking { MemberId = Id(101), SessionId = prior.Id, Status = BookingStatus.NoShow });
        }
        await db.SaveChangesAsync();
        await Assert.ThrowsAsync<ForbiddenDomainException>(() => Complete(107));
        await Complete();
        var unlock = clock.Now.AddDays(7);
        clock.Now = clock.Now.AddMinutes(1);
        await Complete();
        Assert.Equal(unlock, (await db.Members.AsNoTracking().SingleAsync(m => m.Id == Id(101))).BookingLockedUntil);
        Assert.Equal(1, await db.Bookings.CountAsync(b => b.SessionId == yoga.Id && b.Status == BookingStatus.NoShow));
        var next = await db.ClassSessions.SingleAsync(s => s.Id == Id(602));
        next.StartsAt = unlock.AddHours(2);
        next.EndsAt = unlock.AddHours(3);
        await db.SaveChangesAsync();
        await Assert.ThrowsAsync<ForbiddenDomainException>(() => Book(101, 602));
        clock.Now = unlock;
        await Book(101, 602);
    }

    [PostgresFact]
    public async Task Checked_in_keeps_seat_and_old_absences_do_not_trigger_lock()
    {
        await using var db = Open();
        var booked = await Book(101);
        await db.Bookings.Where(b => b.Id == booked.BookingId)
            .ExecuteUpdateAsync(u => u.SetProperty(b => b.Status, BookingStatus.CheckedIn));
        await Assert.ThrowsAsync<SessionFullException>(() => Book(102));
        var yoga = await db.ClassSessions.SingleAsync(s => s.Id == Id(601));
        yoga.Capacity = 2;
        await db.SaveChangesAsync();
        await Book(102);
        foreach (var days in new[] { 1, 31 })
        {
            var prior = new ClassSession { Id = Guid.NewGuid(), ClassTypeId = yoga.ClassTypeId, TrainerId = yoga.TrainerId,
                RoomName = "Yoga", Capacity = 1, StartsAt = yoga.StartsAt.AddDays(-days), EndsAt = yoga.EndsAt.AddDays(-days) };
            db.ClassSessions.Add(prior);
            db.Bookings.Add(new Booking { MemberId = Id(102), SessionId = prior.Id, Status = BookingStatus.NoShow });
        }
        await db.SaveChangesAsync();
        clock.Now = yoga.EndsAt;
        await Complete();
        Assert.Equal(BookingStatus.CheckedIn, (await db.Bookings.SingleAsync(b => b.Id == booked.BookingId)).Status);
        Assert.Null((await db.Members.AsNoTracking().SingleAsync(m => m.Id == Id(102))).BookingLockedUntil);
    }
}

