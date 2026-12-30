using System.Globalization;
using GymHub.Application.DTOs.Catalog;
using GymHub.Application.Interfaces;
using GymHub.Domain.Entities;
using GymHub.Domain.Enums;
using GymHub.Domain.Exceptions;

namespace GymHub.Application.Services;

public interface ICatalogService
{
    Task<IReadOnlyList<ClassTypeDto>> GetClassTypesAsync(CancellationToken ct = default);
    Task<ClassTypeDto> GetClassTypeBySlugAsync(string slug, CancellationToken ct = default);
    Task<IReadOnlyList<TrainerDto>> GetTrainersAsync(CancellationToken ct = default);
    Task<SessionListResponseDto> GetSessionsAsync(
        SessionFilterQuery filter,
        Guid? currentMemberId = null,
        CancellationToken ct = default);
    Task<ClassSessionDto> CreateSessionAsync(UpsertSessionRequest request, CancellationToken ct = default);
    Task<ClassSessionDto> UpdateSessionAsync(Guid id, UpsertSessionRequest request, CancellationToken ct = default);
    Task<ClassSessionDto> CompleteSessionAsync(
        Guid sessionId,
        Guid actorMemberId,
        bool isAdmin,
        CancellationToken ct = default);
}

public sealed class CatalogService(
    IClassTypeRepository classTypes,
    ITrainerRepository trainers,
    IClassSessionRepository sessions,
    IUnitOfWork unitOfWork,
    TimeProvider clock) : ICatalogService
{
    public async Task<IReadOnlyList<ClassTypeDto>> GetClassTypesAsync(CancellationToken ct = default)
    {
        var allTypes = await classTypes.GetAllAsync(ct);
        var allTrainers = (await trainers.GetAllAsync(ct)).ToDictionary(t => t.Id);
        var allSessions = await sessions.GetAllAsync(ct);

        return allTypes
            .OrderBy(t => t.Name, StringComparer.OrdinalIgnoreCase)
            .Select(type => MapClassType(type, allSessions, allTrainers))
            .ToList();
    }

    public async Task<ClassTypeDto> GetClassTypeBySlugAsync(string slug, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(slug))
        {
            throw new NotFoundDomainException("Không tìm thấy lớp học này.");
        }

        var normalized = slug.Trim().ToLowerInvariant();
        var classType = await classTypes.GetBySlugAsync(normalized, ct)
            ?? throw new NotFoundDomainException($"Không tìm thấy lớp học với slug '{slug}'.");

        var allTrainers = (await trainers.GetAllAsync(ct)).ToDictionary(t => t.Id);
        var allSessions = await sessions.GetAllAsync(ct);
        return MapClassType(classType, allSessions, allTrainers);
    }

    public async Task<IReadOnlyList<TrainerDto>> GetTrainersAsync(CancellationToken ct = default)
    {
        var list = await trainers.GetAllAsync(ct);
        return list
            .OrderBy(t => t.FullName, StringComparer.OrdinalIgnoreCase)
            .Select(t => new TrainerDto(t.Id, t.FullName, t.Slug, t.Specialty ?? string.Empty))
            .ToList();
    }

    public async Task<SessionListResponseDto> GetSessionsAsync(
        SessionFilterQuery filter,
        Guid? currentMemberId = null,
        CancellationToken ct = default)
    {
        var allTypes = (await classTypes.GetAllAsync(ct)).ToDictionary(t => t.Id);
        var allTrainers = (await trainers.GetAllAsync(ct)).ToDictionary(t => t.Id);
        var query = (await sessions.GetAllAsync(ct)).AsEnumerable();

        var includeRoster = false;
        if (!string.IsNullOrWhiteSpace(filter.Trainer))
        {
            if (string.Equals(filter.Trainer.Trim(), "me", StringComparison.OrdinalIgnoreCase))
            {
                if (currentMemberId is null)
                {
                    throw new UnauthorizedDomainException("Cần đăng nhập tài khoản HLV để xem lịch dạy của bạn.");
                }

                var trainer = await trainers.GetByMemberIdAsync(currentMemberId.Value, ct);
                if (trainer is null)
                {
                    return new SessionListResponseDto([], 0);
                }

                query = query.Where(s => s.TrainerId == trainer.Id);
                includeRoster = true;
            }
            else if (Guid.TryParse(filter.Trainer.Trim(), out var trainerGuid))
            {
                query = query.Where(s => s.TrainerId == trainerGuid);
            }
            else
            {
                var slugLower = filter.Trainer.Trim().ToLowerInvariant();
                var matchedIds = allTrainers.Values
                    .Where(t => t.Slug.Equals(slugLower, StringComparison.OrdinalIgnoreCase))
                    .Select(t => t.Id)
                    .ToHashSet();
                query = query.Where(s => matchedIds.Contains(s.TrainerId));
            }
        }

        if (!string.IsNullOrWhiteSpace(filter.Type))
        {
            var typeFilter = filter.Type.Trim();
            if (Guid.TryParse(typeFilter, out var typeGuid))
            {
                query = query.Where(s => s.ClassTypeId == typeGuid);
            }
            else
            {
                var matchedTypeIds = allTypes.Values
                    .Where(t => t.Slug.Equals(typeFilter, StringComparison.OrdinalIgnoreCase))
                    .Select(t => t.Id)
                    .ToHashSet();
                query = query.Where(s => matchedTypeIds.Contains(s.ClassTypeId));
            }
        }

        if (filter.From.HasValue)
        {
            query = query.Where(s => s.StartsAt >= filter.From.Value);
        }

        if (filter.To.HasValue)
        {
            query = query.Where(s => s.StartsAt <= filter.To.Value);
        }

        var ordered = query.OrderBy(s => s.StartsAt).ToList();
        var totalCount = ordered.Count;
        var page = Math.Max(1, filter.Page);
        var pageSize = Math.Clamp(filter.PageSize, 1, 100);
        var pageItems = ordered.Skip((page - 1) * pageSize).Take(pageSize).ToList();

        var bookingCounts = await sessions.GetActiveBookingCountsAsync(pageItems.Select(s => s.Id), ct);

        var dtos = new List<ClassSessionDto>(pageItems.Count);
        foreach (var s in pageItems)
        {
            IReadOnlyList<SessionRosterItemDto>? roster = null;
            if (includeRoster)
            {
                roster = await BuildRosterAsync(s.Id, ct);
            }

            dtos.Add(MapSession(
                s,
                allTypes.GetValueOrDefault(s.ClassTypeId),
                allTrainers.GetValueOrDefault(s.TrainerId),
                bookingCounts.GetValueOrDefault(s.Id, 0),
                roster));
        }

        return new SessionListResponseDto(dtos, totalCount);
    }

    public async Task<ClassSessionDto> CreateSessionAsync(
        UpsertSessionRequest request,
        CancellationToken ct = default)
    {
        ValidateUpsertRequest(request);

        var classType = await classTypes.GetByIdAsync(request.ClassTypeId, ct)
            ?? throw new NotFoundDomainException("Không tìm thấy loại lớp học đã chọn.");

        var trainer = await trainers.GetByIdAsync(request.TrainerId, ct)
            ?? throw new NotFoundDomainException("Không tìm thấy huấn luyện viên đã chọn.");

        var conflict = await sessions.FindOverlappingForTrainerAsync(
            request.TrainerId,
            request.StartsAt,
            request.EndsAt,
            excludeSessionId: null,
            ct);

        if (conflict is not null)
        {
            throw new ConflictException(
                $"HLV {trainer.FullName} đã có lịch dạy bị trùng khung giờ này (QT3).");
        }

        var entity = new ClassSession
        {
            Id = Guid.NewGuid(),
            ClassTypeId = request.ClassTypeId,
            TrainerId = request.TrainerId,
            RoomName = request.Room.Trim(),
            StartsAt = request.StartsAt.ToUniversalTime(),
            EndsAt = request.EndsAt.ToUniversalTime(),
            Capacity = request.Capacity
        };

        await sessions.AddAsync(entity, ct);
        await unitOfWork.SaveChangesAsync(ct);

        return MapSession(entity, classType, trainer, bookedCount: 0, roster: null);
    }

    public async Task<ClassSessionDto> UpdateSessionAsync(
        Guid id,
        UpsertSessionRequest request,
        CancellationToken ct = default)
    {
        ValidateUpsertRequest(request);

        var entity = await sessions.GetByIdAsync(id, ct)
            ?? throw new NotFoundDomainException("Không tìm thấy buổi lớp cần cập nhật.");

        var classType = await classTypes.GetByIdAsync(request.ClassTypeId, ct)
            ?? throw new NotFoundDomainException("Không tìm thấy loại lớp học đã chọn.");

        var trainer = await trainers.GetByIdAsync(request.TrainerId, ct)
            ?? throw new NotFoundDomainException("Không tìm thấy huấn luyện viên đã chọn.");

        var bookedCount = await sessions.CountActiveBookingsAsync(id, ct);
        if (request.Capacity < bookedCount)
        {
            throw new DomainException(
                $"Sức chứa mới ({request.Capacity}) không được nhỏ hơn số học viên đã đặt ({bookedCount}).");
        }

        var conflict = await sessions.FindOverlappingForTrainerAsync(
            request.TrainerId,
            request.StartsAt,
            request.EndsAt,
            excludeSessionId: id,
            ct);

        if (conflict is not null)
        {
            throw new ConflictException(
                $"HLV {trainer.FullName} đã có lịch dạy bị trùng khung giờ này (QT3).");
        }

        entity.ClassTypeId = request.ClassTypeId;
        entity.TrainerId = request.TrainerId;
        entity.RoomName = request.Room.Trim();
        entity.StartsAt = request.StartsAt.ToUniversalTime();
        entity.EndsAt = request.EndsAt.ToUniversalTime();
        entity.Capacity = request.Capacity;

        await unitOfWork.SaveChangesAsync(ct);

        return MapSession(entity, classType, trainer, bookedCount, roster: null);
    }

    public async Task<ClassSessionDto> CompleteSessionAsync(
        Guid sessionId,
        Guid actorMemberId,
        bool isAdmin,
        CancellationToken ct = default)
    {
        var entity = await sessions.GetByIdAsync(sessionId, ct)
            ?? throw new NotFoundDomainException("Không tìm thấy buổi lớp cần chốt điểm danh.");

        if (!isAdmin)
        {
            var trainer = await trainers.GetByMemberIdAsync(actorMemberId, ct);
            if (trainer is null || trainer.Id != entity.TrainerId)
            {
                throw new ForbiddenDomainException("Bạn chỉ được phép chốt buổi lớp do mình phụ trách.");
            }
        }

        var now = clock.GetUtcNow();
        var bookings = await sessions.GetBookingsForSessionAsync(sessionId, ct);
        foreach (var booking in bookings)
        {
            if (booking.Status == BookingStatus.Booked)
            {
                booking.Status = BookingStatus.NoShow;
                booking.UpdatedAt = now;
            }
        }

        await unitOfWork.SaveChangesAsync(ct);

        var classType = await classTypes.GetByIdAsync(entity.ClassTypeId, ct);
        var trainerEntity = await trainers.GetByIdAsync(entity.TrainerId, ct);
        var roster = await BuildRosterAsync(sessionId, ct);
        var bookedCount = bookings.Count(b => b.Status is BookingStatus.Booked or BookingStatus.CheckedIn);

        return MapSession(entity, classType, trainerEntity, bookedCount, roster, forceStatus: "Completed");
    }

    private static void ValidateUpsertRequest(UpsertSessionRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Room) || request.Room.Trim().Length < 2)
        {
            throw new DomainException("Tên phòng tối thiểu 2 ký tự.");
        }

        if (request.Capacity is < 1 or > 100)
        {
            throw new DomainException("Sức chứa phải từ 1 đến 100 học viên.");
        }

        if (request.EndsAt <= request.StartsAt)
        {
            throw new DomainException("Thời gian kết thúc phải sau thời gian bắt đầu.");
        }
    }

    private async Task<IReadOnlyList<SessionRosterItemDto>> BuildRosterAsync(
        Guid sessionId,
        CancellationToken ct)
    {
        var bookings = await sessions.GetBookingsForSessionAsync(sessionId, ct);
        if (bookings.Count == 0)
        {
            return [];
        }

        var memberNames = await sessions.GetMemberNamesAsync(bookings.Select(b => b.MemberId), ct);
        return bookings
            .OrderBy(b => b.BookedAt)
            .Select(b => new SessionRosterItemDto(
                b.Id,
                b.MemberId,
                memberNames.GetValueOrDefault(b.MemberId, "Hội viên"),
                b.Status.ToString()))
            .ToList();
    }

    private ClassTypeDto MapClassType(
        ClassType type,
        IReadOnlyList<ClassSession> allSessions,
        Dictionary<Guid, Trainer> trainerMap)
    {
        var now = clock.GetUtcNow();
        var typeSessions = allSessions
            .Where(s => s.ClassTypeId == type.Id)
            .OrderBy(s => s.StartsAt)
            .ToList();

        var next = typeSessions.FirstOrDefault(s => s.StartsAt >= now && s.CompletedAt is null);
        var representative = next ?? typeSessions.LastOrDefault();
        var durationMin = representative is not null
            ? Math.Max(15, (int)Math.Round((representative.EndsAt - representative.StartsAt).TotalMinutes))
            : 60;
        var capacity = representative?.Capacity ?? 15;
        var trainerName = representative is not null && trainerMap.TryGetValue(representative.TrainerId, out var tr)
            ? tr.FullName
            : "Đang cập nhật";
        var nextSchedule = next is not null
            ? FormatScheduleVi(next.StartsAt, next.EndsAt)
            : "Chưa có lịch sắp tới";

        return new ClassTypeDto(
            type.Id,
            type.Slug,
            type.Name,
            "Mọi trình độ",
            durationMin,
            capacity,
            trainerName,
            type.Description ?? string.Empty,
            nextSchedule);
    }

    private ClassSessionDto MapSession(
        ClassSession session,
        ClassType? classType,
        Trainer? trainer,
        int bookedCount,
        IReadOnlyList<SessionRosterItemDto>? roster,
        string? forceStatus = null)
    {
        var status = forceStatus ?? (session.CompletedAt is not null ? "Completed" : "Scheduled");
        return new ClassSessionDto(
            session.Id,
            session.ClassTypeId,
            classType?.Name ?? "Lớp học",
            classType?.Slug ?? string.Empty,
            session.TrainerId,
            trainer?.FullName ?? "Huấn luyện viên",
            session.RoomName,
            session.StartsAt,
            session.EndsAt,
            session.Capacity,
            bookedCount,
            status,
            roster);
    }

    private static string FormatScheduleVi(DateTimeOffset startsAt, DateTimeOffset endsAt)
    {
        var tz = TimeSpan.FromHours(7);
        var localStart = startsAt.ToOffset(tz);
        var localEnd = endsAt.ToOffset(tz);
        var vi = CultureInfo.GetCultureInfo("vi-VN");
        return $"{localStart.ToString("ddd, dd/MM", vi)} · {localStart:HH:mm} – {localEnd:HH:mm}";
    }
}
