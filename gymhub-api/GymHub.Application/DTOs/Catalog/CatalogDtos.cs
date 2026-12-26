namespace GymHub.Application.DTOs.Catalog;

public sealed record ClassTypeDto(
    Guid Id,
    string Slug,
    string Name,
    string Level,
    int DurationMin,
    int Capacity,
    string TrainerName,
    string Description,
    string NextSchedule);

public sealed record TrainerDto(
    Guid Id,
    string FullName,
    string Slug,
    string Specialty);

public sealed record SessionRosterItemDto(
    Guid BookingId,
    Guid MemberId,
    string MemberName,
    string Status);

public sealed record ClassSessionDto(
    Guid Id,
    Guid ClassTypeId,
    string ClassTypeName,
    string ClassTypeSlug,
    Guid TrainerId,
    string TrainerName,
    string Room,
    DateTimeOffset StartsAt,
    DateTimeOffset EndsAt,
    int Capacity,
    int BookedCount,
    string Status,
    IReadOnlyList<SessionRosterItemDto>? Roster = null);

public sealed record SessionListResponseDto(
    IReadOnlyList<ClassSessionDto> Items,
    int TotalCount);

public sealed record SessionFilterQuery(
    DateTimeOffset? From = null,
    DateTimeOffset? To = null,
    string? Type = null,
    string? Trainer = null,
    int Page = 1,
    int PageSize = 50);

public sealed record UpsertSessionRequest(
    Guid ClassTypeId,
    Guid TrainerId,
    string Room,
    DateTimeOffset StartsAt,
    DateTimeOffset EndsAt,
    int Capacity);
