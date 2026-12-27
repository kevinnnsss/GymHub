using GymHub.Application.DTOs.CheckIns;
using GymHub.Application.Interfaces;
using GymHub.Domain.Entities;
using GymHub.Domain.Enums;
using GymHub.Domain.Exceptions;
using Microsoft.EntityFrameworkCore;

namespace GymHub.Infrastructure.Persistence.Repositories;

public sealed class CheckInRepository(GymHubDbContext db) : ICheckInRepository
{
    public async Task<CheckInResult> RecordAsync(Guid memberId, string fingerprint, DateTimeOffset now, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var earliest = now.AddMinutes(-15);
        var until = now.AddMinutes(15);
        // Match BookingService's lock order. Recheck the booking after any cancellation or completion.
        var candidates = from b in db.Bookings
                         join s in db.ClassSessions on b.SessionId equals s.Id
                         join c in db.ClassTypes on s.ClassTypeId equals c.Id
                         where b.MemberId == memberId && s.CompletedAt == null
                             && s.StartsAt >= earliest && s.StartsAt <= until
                             && (b.Status == BookingStatus.Booked || b.Status == BookingStatus.CheckedIn)
                         orderby s.StartsAt, s.Id
                         select new { Booking = b, c.Name };
        var session = await candidates.Select(x => (Guid?)x.Booking.SessionId).FirstOrDefaultAsync(ct);
        if (session is Guid id)
            await db.ClassSessions.FromSqlInterpolated($"SELECT * FROM class_sessions WHERE id = {id} FOR UPDATE")
                .SingleOrDefaultAsync(ct);
        var member = await db.Members.FromSqlInterpolated($"SELECT * FROM members WHERE id = {memberId} FOR UPDATE")
            .SingleOrDefaultAsync(ct);
        var date = DateOnly.FromDateTime(now.ToOffset(TimeSpan.FromHours(7)).DateTime);
        if (member == null || !await db.Memberships.AnyAsync(m => m.MemberId == memberId
            && m.Status == MembershipStatus.Active && m.StartDate <= date && date <= m.EndDate, ct))
            throw new ForbiddenDomainException("Hội viên không có gói tập còn hiệu lực.");

        var match = session == null ? null : await candidates.FirstOrDefaultAsync(x => x.Booking.SessionId == session, ct);
        if (match?.Booking.Status == BookingStatus.CheckedIn)
            return new(member.FullName, false, match.Name, match.Booking.UpdatedAt,
                "Hội viên đã điểm danh lớp này.", true);

        if (match != null)
        {
            match.Booking.Status = BookingStatus.CheckedIn;
            match.Booking.UpdatedAt = now;
        }
        db.CheckIns.Add(new CheckIn { MemberId = memberId, BookingId = match?.Booking.Id,
            CheckedInAt = now, QrToken = fingerprint });
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return new(member.FullName, match != null, match?.Name, now, match == null
            ? "Đã ghi nhận vào cổng. Không có lớp trong khung điểm danh."
            : "Đã ghi nhận vào cổng và điểm danh lớp.");
    }
}
