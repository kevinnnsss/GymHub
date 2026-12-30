using GymHub.Domain.Entities;

namespace GymHub.Application.Interfaces;

public interface IClassTypeRepository
{
    Task<IReadOnlyList<ClassType>> GetAllAsync(CancellationToken ct = default);
    Task<ClassType?> GetByIdAsync(Guid id, CancellationToken ct = default);
    Task<ClassType?> GetBySlugAsync(string slug, CancellationToken ct = default);
}

public interface ITrainerRepository
{
    Task<IReadOnlyList<Trainer>> GetAllAsync(CancellationToken ct = default);
    Task<Trainer?> GetByIdAsync(Guid id, CancellationToken ct = default);
    Task<Trainer?> GetByIdForUpdateAsync(Guid id, CancellationToken ct = default);
    Task<Trainer?> GetByMemberIdAsync(Guid memberId, CancellationToken ct = default);
    Task<Trainer?> GetByMemberIdForUpdateAsync(Guid memberId, CancellationToken ct = default);
    Task<bool> ExistsBySlugAsync(string slug, Guid? excludeTrainerId = null, CancellationToken ct = default);
    Task<bool> HasSessionsAsync(Guid trainerId, CancellationToken ct = default);
    Task<IReadOnlyDictionary<Guid, int>> GetWeeklySessionCountsAsync(
        DateTimeOffset fromUtc,
        DateTimeOffset toUtc,
        CancellationToken ct = default);
    Task AddAsync(Trainer trainer, CancellationToken ct = default);
    void Remove(Trainer trainer);
}

public interface IClassSessionRepository
{
    Task<IReadOnlyList<ClassSession>> GetAllAsync(CancellationToken ct = default);
    Task<ClassSession?> GetByIdAsync(Guid id, CancellationToken ct = default);
    Task<ClassSession?> FindOverlappingForTrainerAsync(
        Guid trainerId,
        DateTimeOffset startsAt,
        DateTimeOffset endsAt,
        Guid? excludeSessionId = null,
        CancellationToken ct = default);
    Task<int> CountActiveBookingsAsync(Guid sessionId, CancellationToken ct = default);
    Task<IReadOnlyList<Booking>> GetBookingsForSessionAsync(Guid sessionId, CancellationToken ct = default);
    Task<IReadOnlyDictionary<Guid, int>> GetActiveBookingCountsAsync(
        IEnumerable<Guid> sessionIds,
        CancellationToken ct = default);
    Task<IReadOnlyDictionary<Guid, string>> GetMemberNamesAsync(
        IEnumerable<Guid> memberIds,
        CancellationToken ct = default);
    Task AddAsync(ClassSession session, CancellationToken ct = default);
}
