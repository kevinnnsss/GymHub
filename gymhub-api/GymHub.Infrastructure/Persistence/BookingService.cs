using GymHub.Application.Services;
using GymHub.Domain.Entities;
using GymHub.Domain.Enums;
using GymHub.Domain.Exceptions;
using Microsoft.EntityFrameworkCore;

namespace GymHub.Infrastructure.Persistence;

public sealed record BookingResult(Guid BookingId, Guid SessionId, string Status)
{
    public static BookingResult From(Booking booking) =>
        new(booking.Id, booking.SessionId, booking.Status.ToString());
}

public sealed class BookingService(GymHubDbContext db, TimeProvider clock, IWaitlistService? waitlistService = null)
{
    // Every writer locks the session before locking any member. Concurrent bookings
    // for different sessions also serialize on the member for the overlap check.
    private async Task<ClassSession> LockSession(Guid id, CancellationToken ct) =>
        await db.ClassSessions.FromSqlInterpolated(
            $"SELECT * FROM class_sessions WHERE id = {id} FOR UPDATE").SingleOrDefaultAsync(ct)
        ?? throw new NotFoundDomainException("Không tìm thấy buổi tập.");

    private Task<Member> LockMember(Guid id, CancellationToken ct) =>
        db.Members.FromSqlInterpolated($"SELECT * FROM members WHERE id = {id} FOR UPDATE").SingleAsync(ct);

    private IQueryable<Booking> Occupied => db.Bookings.Where(b =>
        b.Status == BookingStatus.Booked || b.Status == BookingStatus.CheckedIn);

    public async Task<BookingResult> Book(Guid memberId, Guid sessionId, bool joinWaitlist, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var session = await LockSession(sessionId, ct);
        var member = await LockMember(memberId, ct);
        var now = clock.GetUtcNow();
        if (session.StartsAt <= now || session.CompletedAt != null)
            throw new DomainException("Buổi tập đã bắt đầu.");
        if (!member.CanBook(now))
            throw new ForbiddenDomainException("Bạn đang bị khoá đặt lớp.");
        var date = DateOnly.FromDateTime(session.StartsAt.ToOffset(TimeSpan.FromHours(7)).DateTime);
        if (!await db.Memberships.AnyAsync(m => m.MemberId == memberId && m.Status == MembershipStatus.Active
                && m.StartDate <= date && date <= m.EndDate, ct))
            throw new ForbiddenDomainException("Gói tập không có hiệu lực vào ngày học.");
        if (await db.Bookings.AnyAsync(b => b.MemberId == memberId && b.SessionId == sessionId
                && b.Status != BookingStatus.Cancelled, ct))
            throw new ConflictException("Bạn đã đăng ký buổi này.");
        var overlap = from b in Occupied
                      join s in db.ClassSessions on b.SessionId equals s.Id
                      where b.MemberId == memberId && s.StartsAt < session.EndsAt && session.StartsAt < s.EndsAt
                      select b.Id;
        if (await overlap.AnyAsync(ct))
            throw new ConflictException("Buổi tập trùng lịch của bạn.");
        var full = await Occupied.CountAsync(b => b.SessionId == sessionId, ct) >= session.Capacity;
        if (full && !joinWaitlist)
            throw new SessionFullException();

        var booking = new Booking { MemberId = memberId, SessionId = sessionId,
            Status = full ? BookingStatus.Waitlisted : BookingStatus.Booked, BookedAt = now, UpdatedAt = now };
        db.Bookings.Add(booking);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return BookingResult.From(booking);
    }

    public async Task<BookingResult> Cancel(Guid memberId, Guid id, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var sessionId = await db.Bookings.Where(b => b.Id == id && b.MemberId == memberId)
            .Select(b => (Guid?)b.SessionId).SingleOrDefaultAsync(ct)
            ?? throw new NotFoundDomainException("Không tìm thấy lượt đặt của bạn.");
        var session = await LockSession(sessionId, ct);
        var booking = await db.Bookings.SingleAsync(b => b.Id == id, ct);
        var wasBooked = false;
        if (booking.Status != BookingStatus.Cancelled)
        {
            var now = clock.GetUtcNow();
            if (booking.Status != BookingStatus.Booked && booking.Status != BookingStatus.Waitlisted)
                throw new DomainException("Trạng thái hiện tại không cho phép huỷ.");
            if (session.StartsAt - now < TimeSpan.FromHours(2))
                throw new DomainException("Cần huỷ trước giờ tập ít nhất hai giờ.");
            wasBooked = booking.Status == BookingStatus.Booked;
            booking.Status = BookingStatus.Cancelled;
            booking.UpdatedAt = now;
            await db.SaveChangesAsync(ct);
        }
        await transaction.CommitAsync(ct);

        // Chỉ đôn hàng chờ & đẩy sự kiện Kafka/Email khi 1 chỗ Booked thực sự vừa được giải phóng (QT4)
        if (wasBooked && waitlistService is not null)
        {
            await waitlistService.PromoteNextFromWaitlistAsync(sessionId, ct);
        }

        return BookingResult.From(booking);
    }

    public async Task Complete(Guid trainerMemberId, Guid sessionId, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var session = await LockSession(sessionId, ct);
        if (!await db.Trainers.AnyAsync(t => t.Id == session.TrainerId && t.MemberId == trainerMemberId, ct))
            throw new ForbiddenDomainException("Chỉ HLV phụ trách mới được chốt buổi.");
        var now = clock.GetUtcNow();
        if (session.EndsAt > now)
            throw new DomainException("Chỉ có thể chốt khi buổi tập đã kết thúc.");
        if (session.CompletedAt == null)
        {
            var absent = await db.Bookings.Where(b => b.SessionId == sessionId && b.Status == BookingStatus.Booked)
                .OrderBy(b => b.MemberId).ToListAsync(ct);
            var cutoff = now.AddDays(-30);
            foreach (var booking in absent)
            {
                var member = await LockMember(booking.MemberId, ct);
                var prior = from b in db.Bookings
                            join s in db.ClassSessions on b.SessionId equals s.Id
                            where b.MemberId == member.Id && b.Status == BookingStatus.NoShow
                                && s.EndsAt >= cutoff && s.EndsAt <= now
                            select b.Id;
                if (session.EndsAt >= cutoff && await prior.CountAsync(ct) >= 2 && member.CanBook(now))
                    member.LockBookingUntil(now.AddDays(7));
                booking.Status = BookingStatus.NoShow;
                booking.UpdatedAt = now;
            }
            session.CompletedAt = now;
            await db.SaveChangesAsync(ct);
        }
        await transaction.CommitAsync(ct);
    }
}

