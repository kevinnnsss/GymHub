using GymHub.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace GymHub.Infrastructure.Persistence;

public sealed record RosterItem(Guid BookingId, Guid MemberId, string MemberName, string Status);
public sealed record SessionView(Guid Id, Guid ClassTypeId, string ClassTypeName, string ClassTypeSlug,
    Guid TrainerId, string TrainerName, string Room, DateTimeOffset StartsAt, DateTimeOffset EndsAt,
    int Capacity, int BookedCount, string Status, List<RosterItem>? Roster);
public sealed record BookingHistory(Guid BookingId, Guid SessionId, string ClassName,
    DateTimeOffset StartsAt, DateTimeOffset BookedAt, string Status);

public sealed class SessionQueries(GymHubDbContext db)
{
    public sealed record ClassTypeView(Guid Id, string Slug, string Name, string Description);

    public Task<List<ClassTypeView>> ClassTypes(string? slug, CancellationToken ct) =>
        db.ClassTypes.Where(c => slug == null || c.Slug == slug).OrderBy(c => c.Name)
            .Select(c => new ClassTypeView(c.Id, c.Slug, c.Name, c.Description ?? "")).ToListAsync(ct);

    public Task<List<BookingHistory>> History(Guid memberId, CancellationToken ct) =>
        (from b in db.Bookings
         join s in db.ClassSessions on b.SessionId equals s.Id
         join c in db.ClassTypes on s.ClassTypeId equals c.Id
         where b.MemberId == memberId
         orderby b.BookedAt descending, b.Id
         select new BookingHistory(b.Id, s.Id, c.Name, s.StartsAt, b.BookedAt, b.Status.ToString()))
        .ToListAsync(ct);

    public Task<List<SessionView>> List(Guid? trainerMember, string? trainer, string? type,
        DateTimeOffset? from, DateTimeOffset? to, Guid? sessionId, CancellationToken ct)
    {
        var rows = from s in db.ClassSessions
                   join c in db.ClassTypes on s.ClassTypeId equals c.Id
                   join t in db.Trainers on s.TrainerId equals t.Id
                   select new { s, c, t };
        if (trainerMember.HasValue) rows = rows.Where(x => x.t.MemberId == trainerMember);
        if (trainer != null) rows = rows.Where(x => x.t.Slug == trainer || x.t.Id.ToString() == trainer);
        if (type != null) rows = rows.Where(x => x.c.Slug == type || x.c.Id.ToString() == type);
        if (from.HasValue) rows = rows.Where(x => x.s.StartsAt >= from.Value.ToUniversalTime());
        if (to.HasValue) rows = rows.Where(x => x.s.StartsAt <= to.Value.ToUniversalTime());
        if (sessionId.HasValue) rows = rows.Where(x => x.s.Id == sessionId);
        return rows.OrderBy(x => x.s.StartsAt).ThenBy(x => x.s.Id).Select(x => new SessionView(
            x.s.Id, x.c.Id, x.c.Name, x.c.Slug, x.t.Id, x.t.FullName, x.s.RoomName,
            x.s.StartsAt, x.s.EndsAt, x.s.Capacity, db.Bookings.Count(b => b.SessionId == x.s.Id
                && (b.Status == BookingStatus.Booked || b.Status == BookingStatus.CheckedIn)),
            x.s.CompletedAt == null ? "Scheduled" : "Completed", trainerMember.HasValue ?
                (from b in db.Bookings join m in db.Members on b.MemberId equals m.Id
                 where b.SessionId == x.s.Id orderby b.BookedAt
                 select new RosterItem(b.Id, m.Id, m.FullName, b.Status.ToString())).ToList() : null))
            .ToListAsync(ct);
    }
}

