using GymHub.Application.Interfaces;
using GymHub.Domain.Entities;
using GymHub.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace GymHub.Infrastructure.Persistence.Repositories;

public sealed class ClassTypeRepository(GymHubDbContext db) : IClassTypeRepository
{
    public async Task<IReadOnlyList<ClassType>> GetAllAsync(CancellationToken ct = default) =>
        await db.ClassTypes.AsNoTracking().ToListAsync(ct);

    public Task<ClassType?> GetByIdAsync(Guid id, CancellationToken ct = default) =>
        db.ClassTypes.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);

    public Task<ClassType?> GetBySlugAsync(string slug, CancellationToken ct = default) =>
        db.ClassTypes.AsNoTracking().FirstOrDefaultAsync(x => x.Slug == slug, ct);
}

public sealed class TrainerRepository(GymHubDbContext db) : ITrainerRepository
{
    public async Task<IReadOnlyList<Trainer>> GetAllAsync(CancellationToken ct = default) =>
        await db.Trainers.AsNoTracking().ToListAsync(ct);

    public Task<Trainer?> GetByIdAsync(Guid id, CancellationToken ct = default) =>
        db.Trainers.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);

    public Task<Trainer?> GetByIdForUpdateAsync(Guid id, CancellationToken ct = default) =>
        db.Trainers.FirstOrDefaultAsync(x => x.Id == id, ct);

    public Task<Trainer?> GetByMemberIdAsync(Guid memberId, CancellationToken ct = default) =>
        db.Trainers.AsNoTracking().FirstOrDefaultAsync(x => x.MemberId == memberId, ct);

    public Task<Trainer?> GetByMemberIdForUpdateAsync(Guid memberId, CancellationToken ct = default) =>
        db.Trainers.FirstOrDefaultAsync(x => x.MemberId == memberId, ct);

    public Task<bool> ExistsBySlugAsync(string slug, Guid? excludeTrainerId = null, CancellationToken ct = default)
    {
        var query = db.Trainers.AsNoTracking().Where(x => x.Slug == slug);
        if (excludeTrainerId.HasValue)
        {
            query = query.Where(x => x.Id != excludeTrainerId.Value);
        }

        return query.AnyAsync(ct);
    }

    public Task<bool> HasSessionsAsync(Guid trainerId, CancellationToken ct = default) =>
        db.ClassSessions.AsNoTracking().AnyAsync(s => s.TrainerId == trainerId, ct);

    public async Task<IReadOnlyDictionary<Guid, int>> GetWeeklySessionCountsAsync(
        DateTimeOffset fromUtc,
        DateTimeOffset toUtc,
        CancellationToken ct = default) =>
        await db.ClassSessions.AsNoTracking()
            .Where(s => s.StartsAt >= fromUtc && s.StartsAt < toUtc)
            .GroupBy(s => s.TrainerId)
            .Select(g => new { TrainerId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.TrainerId, x => x.Count, ct);

    public Task AddAsync(Trainer trainer, CancellationToken ct = default) =>
        db.Trainers.AddAsync(trainer, ct).AsTask();

    public void Remove(Trainer trainer) =>
        db.Trainers.Remove(trainer);
}

public sealed class ClassSessionRepository(GymHubDbContext db) : IClassSessionRepository
{
    public async Task<IReadOnlyList<ClassSession>> GetAllAsync(CancellationToken ct = default) =>
        await db.ClassSessions.AsNoTracking().ToListAsync(ct);

    public Task<ClassSession?> GetByIdAsync(Guid id, CancellationToken ct = default) =>
        db.ClassSessions.FirstOrDefaultAsync(x => x.Id == id, ct);

    public Task<ClassSession?> FindOverlappingForTrainerAsync(
        Guid trainerId,
        DateTimeOffset startsAt,
        DateTimeOffset endsAt,
        Guid? excludeSessionId = null,
        CancellationToken ct = default)
    {
        var startUtc = startsAt.ToUniversalTime();
        var endUtc = endsAt.ToUniversalTime();

        var query = db.ClassSessions.AsNoTracking()
            .Where(s => s.TrainerId == trainerId && s.StartsAt < endUtc && s.EndsAt > startUtc);

        if (excludeSessionId.HasValue)
        {
            query = query.Where(s => s.Id != excludeSessionId.Value);
        }

        return query.FirstOrDefaultAsync(ct);
    }

    public Task<int> CountActiveBookingsAsync(Guid sessionId, CancellationToken ct = default) =>
        db.Bookings.CountAsync(
            b => b.SessionId == sessionId
                && (b.Status == BookingStatus.Booked || b.Status == BookingStatus.CheckedIn),
            ct);

    public async Task<IReadOnlyList<Booking>> GetBookingsForSessionAsync(
        Guid sessionId,
        CancellationToken ct = default) =>
        await db.Bookings.Where(b => b.SessionId == sessionId).ToListAsync(ct);

    public async Task<IReadOnlyDictionary<Guid, int>> GetActiveBookingCountsAsync(
        IEnumerable<Guid> sessionIds,
        CancellationToken ct = default)
    {
        var ids = sessionIds.Distinct().ToList();
        if (ids.Count == 0)
        {
            return new Dictionary<Guid, int>();
        }

        return await db.Bookings.AsNoTracking()
            .Where(b => ids.Contains(b.SessionId)
                && (b.Status == BookingStatus.Booked || b.Status == BookingStatus.CheckedIn))
            .GroupBy(b => b.SessionId)
            .Select(g => new { SessionId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.SessionId, x => x.Count, ct);
    }

    public async Task<IReadOnlyDictionary<Guid, string>> GetMemberNamesAsync(
        IEnumerable<Guid> memberIds,
        CancellationToken ct = default)
    {
        var ids = memberIds.Distinct().ToList();
        if (ids.Count == 0)
        {
            return new Dictionary<Guid, string>();
        }

        return await db.Members.AsNoTracking()
            .Where(m => ids.Contains(m.Id))
            .ToDictionaryAsync(m => m.Id, m => m.FullName, ct);
    }

    public Task AddAsync(ClassSession session, CancellationToken ct = default) =>
        db.ClassSessions.AddAsync(session, ct).AsTask();
}
