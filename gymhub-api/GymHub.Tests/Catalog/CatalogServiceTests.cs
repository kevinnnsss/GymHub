using GymHub.Application.DTOs.Catalog;
using GymHub.Application.Interfaces;
using GymHub.Application.Services;
using GymHub.Domain.Entities;
using GymHub.Domain.Enums;
using GymHub.Domain.Exceptions;
using Moq;

namespace GymHub.Tests.Catalog;

public sealed class CatalogServiceTests
{
    private readonly Mock<IClassTypeRepository> _classTypes = new();
    private readonly Mock<ITrainerRepository> _trainers = new();
    private readonly Mock<IClassSessionRepository> _sessions = new();
    private readonly Mock<IUnitOfWork> _uow = new();
    private readonly CatalogService _sut;

    public CatalogServiceTests()
    {
        _sut = new CatalogService(
            _classTypes.Object,
            _trainers.Object,
            _sessions.Object,
            _uow.Object,
            TimeProvider.System);
    }

    [Fact]
    public async Task GetClassTypeBySlugAsync_WhenMissing_ThrowsNotFound()
    {
        _classTypes.Setup(r => r.GetBySlugAsync("khong-ton-tai", It.IsAny<CancellationToken>()))
            .ReturnsAsync((ClassType?)null);

        await Assert.ThrowsAsync<NotFoundDomainException>(
            () => _sut.GetClassTypeBySlugAsync("khong-ton-tai"));
    }

    [Fact]
    public async Task CreateSessionAsync_WhenTrainerOverlaps_ThrowsConflict_QT3()
    {
        var typeId = Guid.NewGuid();
        var trainerId = Guid.NewGuid();
        var startsAt = new DateTimeOffset(2026, 12, 28, 18, 30, 0, TimeSpan.FromHours(7));
        var endsAt = new DateTimeOffset(2026, 12, 28, 19, 30, 0, TimeSpan.FromHours(7));

        _classTypes.Setup(r => r.GetByIdAsync(typeId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new ClassType { Id = typeId, Name = "Yoga", Slug = "yoga" });
        _trainers.Setup(r => r.GetByIdAsync(trainerId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Trainer { Id = trainerId, MemberId = Guid.NewGuid(), FullName = "HLV Hương", Slug = "hlv-huong" });
        _sessions.Setup(r => r.FindOverlappingForTrainerAsync(trainerId, startsAt, endsAt, null, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new ClassSession
            {
                Id = Guid.NewGuid(),
                ClassTypeId = typeId,
                TrainerId = trainerId,
                RoomName = "Studio A",
                StartsAt = startsAt.AddMinutes(-30),
                EndsAt = startsAt.AddMinutes(30),
                Capacity = 15
            });

        var req = new UpsertSessionRequest(typeId, trainerId, "Studio A", startsAt, endsAt, 15);

        await Assert.ThrowsAsync<ConflictException>(() => _sut.CreateSessionAsync(req));
        _uow.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task CreateSessionAsync_WhenValid_SavesAndReturnsDto()
    {
        var typeId = Guid.NewGuid();
        var trainerId = Guid.NewGuid();
        var startsAt = new DateTimeOffset(2026, 12, 28, 18, 0, 0, TimeSpan.FromHours(7));
        var endsAt = new DateTimeOffset(2026, 12, 28, 19, 0, 0, TimeSpan.FromHours(7));

        _classTypes.Setup(r => r.GetByIdAsync(typeId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new ClassType { Id = typeId, Name = "Yoga Cơ Bản", Slug = "yoga-co-ban" });
        _trainers.Setup(r => r.GetByIdAsync(trainerId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Trainer { Id = trainerId, MemberId = Guid.NewGuid(), FullName = "HLV Hương", Slug = "hlv-huong" });
        _sessions.Setup(r => r.FindOverlappingForTrainerAsync(trainerId, startsAt, endsAt, null, It.IsAny<CancellationToken>()))
            .ReturnsAsync((ClassSession?)null);

        var req = new UpsertSessionRequest(typeId, trainerId, "Studio 1", startsAt, endsAt, 20);
        var dto = await _sut.CreateSessionAsync(req);

        Assert.Equal("Yoga Cơ Bản", dto.ClassTypeName);
        Assert.Equal("HLV Hương", dto.TrainerName);
        Assert.Equal(20, dto.Capacity);
        Assert.Equal(0, dto.BookedCount);
        _sessions.Verify(r => r.AddAsync(It.IsAny<ClassSession>(), It.IsAny<CancellationToken>()), Times.Once);
        _uow.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task CreateSessionAsync_WhenEndsBeforeStarts_ThrowsDomainException()
    {
        var startsAt = new DateTimeOffset(2026, 12, 28, 19, 0, 0, TimeSpan.FromHours(7));
        var endsAt = new DateTimeOffset(2026, 12, 28, 18, 0, 0, TimeSpan.FromHours(7));
        var req = new UpsertSessionRequest(Guid.NewGuid(), Guid.NewGuid(), "Studio 1", startsAt, endsAt, 15);

        await Assert.ThrowsAsync<DomainException>(() => _sut.CreateSessionAsync(req));
    }

    [Fact]
    public async Task UpdateSessionAsync_WhenCapacityBelowBookedCount_ThrowsDomainException()
    {
        var sessionId = Guid.NewGuid();
        var typeId = Guid.NewGuid();
        var trainerId = Guid.NewGuid();
        var startsAt = new DateTimeOffset(2026, 12, 28, 18, 0, 0, TimeSpan.FromHours(7));
        var endsAt = new DateTimeOffset(2026, 12, 28, 19, 0, 0, TimeSpan.FromHours(7));

        _sessions.Setup(r => r.GetByIdAsync(sessionId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new ClassSession
            {
                Id = sessionId,
                ClassTypeId = typeId,
                TrainerId = trainerId,
                RoomName = "Studio 1",
                StartsAt = startsAt,
                EndsAt = endsAt,
                Capacity = 15
            });
        _classTypes.Setup(r => r.GetByIdAsync(typeId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new ClassType { Id = typeId, Name = "Yoga", Slug = "yoga" });
        _trainers.Setup(r => r.GetByIdAsync(trainerId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Trainer { Id = trainerId, MemberId = Guid.NewGuid(), FullName = "HLV Hương", Slug = "hlv-huong" });
        _sessions.Setup(r => r.CountActiveBookingsAsync(sessionId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(10);

        var req = new UpsertSessionRequest(typeId, trainerId, "Studio 1", startsAt, endsAt, 8);

        await Assert.ThrowsAsync<DomainException>(() => _sut.UpdateSessionAsync(sessionId, req));
    }

    [Fact]
    public async Task CompleteSessionAsync_MarksOnlyBookedAsNoShow_AndBlocksOtherTrainer()
    {
        var sessionId = Guid.NewGuid();
        var trainerMemberId = Guid.NewGuid();
        var otherMemberId = Guid.NewGuid();
        var trainerId = Guid.NewGuid();
        var typeId = Guid.NewGuid();

        var session = new ClassSession
        {
            Id = sessionId,
            ClassTypeId = typeId,
            TrainerId = trainerId,
            RoomName = "Studio 1",
            StartsAt = DateTimeOffset.UtcNow.AddHours(-1),
            EndsAt = DateTimeOffset.UtcNow,
            Capacity = 15
        };

        var bookings = new List<Booking>
        {
            new() { Id = Guid.NewGuid(), SessionId = sessionId, MemberId = Guid.NewGuid(), Status = BookingStatus.Booked },
            new() { Id = Guid.NewGuid(), SessionId = sessionId, MemberId = Guid.NewGuid(), Status = BookingStatus.CheckedIn }
        };

        _sessions.Setup(r => r.GetByIdAsync(sessionId, It.IsAny<CancellationToken>())).ReturnsAsync(session);
        _trainers.Setup(r => r.GetByMemberIdAsync(trainerMemberId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Trainer { Id = trainerId, MemberId = trainerMemberId, FullName = "HLV Hương", Slug = "hlv-huong" });
        _trainers.Setup(r => r.GetByMemberIdAsync(otherMemberId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Trainer { Id = Guid.NewGuid(), MemberId = otherMemberId, FullName = "HLV Khác", Slug = "hlv-khac" });
        _sessions.Setup(r => r.GetBookingsForSessionAsync(sessionId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(bookings);
        _sessions.Setup(r => r.GetMemberNamesAsync(It.IsAny<IEnumerable<Guid>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Dictionary<Guid, string>());

        await Assert.ThrowsAsync<ForbiddenDomainException>(
            () => _sut.CompleteSessionAsync(sessionId, otherMemberId, isAdmin: false));

        var result = await _sut.CompleteSessionAsync(sessionId, trainerMemberId, isAdmin: false);

        Assert.Equal("Completed", result.Status);
        Assert.Equal(BookingStatus.NoShow, bookings[0].Status);
        Assert.Equal(BookingStatus.CheckedIn, bookings[1].Status);
        _uow.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once);
    }
}
