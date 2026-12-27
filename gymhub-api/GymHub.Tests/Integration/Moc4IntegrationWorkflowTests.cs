using System.Reflection;
using System.Text.RegularExpressions;
using GymHub.API.Controllers;
using GymHub.Application.DTOs.CheckIns;
using GymHub.Application.DTOs.Reports;
using GymHub.Application.DTOs.Waitlist;
using GymHub.Application.Interfaces;
using GymHub.Application.Services;
using GymHub.Domain.Entities;
using GymHub.Domain.Enums;
using GymHub.Domain.Exceptions;
using GymHub.Infrastructure.Messaging;
using GymHub.Infrastructure.Persistence;
using GymHub.Infrastructure.Persistence.Repositories;
using GymHub.Tests.Bookings;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Npgsql;

namespace GymHub.Tests.Integration;

/// <summary>
/// Kiểm thử tích hợp Mốc 4 (Người B):
/// Đối chiếu Lịch buổi tập, Hàng chờ Waitlist, Kafka/Email Worker, Báo cáo Admin
/// khi ghép cùng luồng Đặt/Huỷ chỗ và Quét QR Check-in (Người A).
/// </summary>
public sealed class Moc4IntegrationWorkflowTests
{
    private static Guid SeedId(int n) => new($"00000000-0000-0000-0000-{n:D12}");

    private sealed class AdjustableClock(DateTimeOffset initialUtc) : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = initialUtc;
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private sealed class InMemoryQrStore : IQrTokenStore
    {
        private readonly Dictionary<string, (Guid MemberId, DateTimeOffset ExpiresAt)> _tokens = new(StringComparer.OrdinalIgnoreCase);
        private readonly TimeProvider _clock;

        public InMemoryQrStore(TimeProvider clock) => _clock = clock;

        public Task StoreAsync(string token, Guid member, TimeSpan lifetime)
        {
            _tokens[token] = (member, _clock.GetUtcNow() + lifetime);
            return Task.CompletedTask;
        }

        public Task<Guid?> ConsumeAsync(string token)
        {
            if (!_tokens.Remove(token, out var entry))
            {
                return Task.FromResult<Guid?>(null);
            }

            return Task.FromResult(entry.ExpiresAt > _clock.GetUtcNow() ? entry.MemberId : (Guid?)null);
        }
    }

    private sealed class CapturingEmailSender : IEmailSender
    {
        public List<EmailMessage> SentMessages { get; } = [];

        public Task<EmailSendResult> SendAsync(EmailMessage message, CancellationToken ct = default)
        {
            SentMessages.Add(message);
            return Task.FromResult(new EmailSendResult(true, "InMemoryTest"));
        }
    }

    private sealed class DirectPublisher(BookingNotificationProcessor processor) : IBookingEventPublisher
    {
        public List<BookingNotificationEvent> PublishedEvents { get; } = [];

        public async Task PublishAsync(BookingNotificationEvent evt, CancellationToken ct = default)
        {
            PublishedEvents.Add(evt);
            await processor.ProcessAsync(evt, ct);
        }
    }

    [Fact]
    public void ControllerRoutes_ShouldHaveNoDuplicateHttpMethodAndTemplate()
    {
        var apiAssembly = typeof(BookingsController).Assembly;
        var controllers = apiAssembly.GetTypes()
            .Where(t => !t.IsAbstract && typeof(ControllerBase).IsAssignableFrom(t))
            .ToList();

        Assert.NotEmpty(controllers);

        var seen = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        var duplicates = new List<string>();

        foreach (var controller in controllers)
        {
            var controllerRoute = controller.GetCustomAttribute<RouteAttribute>()?.Template ?? string.Empty;
            var methods = controller.GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly);

            foreach (var method in methods)
            {
                var httpAttrs = method.GetCustomAttributes<HttpMethodAttribute>().ToList();
                if (httpAttrs.Count == 0)
                {
                    continue;
                }

                foreach (var attr in httpAttrs)
                {
                    var template = CombineTemplates(controllerRoute, attr.Template);
                    var normalized = NormalizeRouteTemplate(template);

                    foreach (var httpMethod in attr.HttpMethods)
                    {
                        var key = $"{httpMethod.ToUpperInvariant()} /{normalized}";
                        var actionName = $"{controller.Name}.{method.Name}";

                        if (seen.TryGetValue(key, out var existing))
                        {
                            duplicates.Add($"{key} -> {existing} vs {actionName}");
                        }
                        else
                        {
                            seen[key] = actionName;
                        }
                    }
                }
            }
        }

        Assert.Empty(duplicates);
    }

    [Fact]
    public async Task WaitlistService_UsesVietnamDate_ForEarlyMorningSession_QT1()
    {
        // 06:00 giờ Việt Nam (+07:00) ngày 24/12/2026 tương ứng 23:00 UTC ngày 23/12/2026.
        // QT1 phải kiểm tra gói tập theo ngày Việt Nam (2026-12-24), khớp với BookingService & CheckInRepository.
        var clock = new AdjustableClock(new DateTimeOffset(2026, 12, 23, 12, 0, 0, TimeSpan.Zero));
        var session = new ClassSession
        {
            Id = Guid.NewGuid(),
            ClassTypeId = Guid.NewGuid(),
            TrainerId = Guid.NewGuid(),
            RoomName = "Studio A",
            StartsAt = new DateTimeOffset(2026, 12, 24, 6, 0, 0, TimeSpan.FromHours(7)).ToUniversalTime(),
            EndsAt = new DateTimeOffset(2026, 12, 24, 7, 0, 0, TimeSpan.FromHours(7)).ToUniversalTime(),
            Capacity = 1
        };
        var member = new Member
        {
            Id = Guid.NewGuid(),
            FullName = "Trần Thị Bình",
            Email = "binh.tran@gymhub.vn",
            PasswordHash = "hash",
            Role = UserRole.Member
        };

        DateOnly? checkedDate = null;
        var repo = new Mock<IWaitlistRepository>();
        repo.Setup(r => r.ExecuteInTransactionAsync(
                It.IsAny<Func<CancellationToken, Task<WaitlistActionResultDto>>>(),
                It.IsAny<CancellationToken>()))
            .Returns((Func<CancellationToken, Task<WaitlistActionResultDto>> fn, CancellationToken ct) => fn(ct));
        repo.Setup(r => r.GetSessionForUpdateAsync(session.Id, It.IsAny<CancellationToken>())).ReturnsAsync(session);
        repo.Setup(r => r.HasActiveMembershipOnAsync(member.Id, It.IsAny<DateOnly>(), It.IsAny<CancellationToken>()))
            .Callback<Guid, DateOnly, CancellationToken>((_, d, _) => checkedDate = d)
            .ReturnsAsync(true);
        repo.Setup(r => r.HasOverlappingActiveBookingAsync(member.Id, session.StartsAt, session.EndsAt, session.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(false);
        repo.Setup(r => r.GetBookingBySessionAndMemberAsync(session.Id, member.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync((Booking?)null);
        repo.Setup(r => r.CountActiveBookingsAsync(session.Id, It.IsAny<CancellationToken>())).ReturnsAsync(1);
        var queue = new List<Booking>();
        repo.Setup(r => r.AddBookingAsync(It.IsAny<Booking>(), It.IsAny<CancellationToken>()))
            .Callback<Booking, CancellationToken>((b, _) => queue.Add(b))
            .Returns(Task.CompletedTask);
        repo.Setup(r => r.GetWaitlistQueueAsync(session.Id, It.IsAny<CancellationToken>())).ReturnsAsync(() => queue);

        var members = new Mock<IMemberRepository>();
        members.Setup(m => m.GetByIdAsync(member.Id, It.IsAny<CancellationToken>())).ReturnsAsync(member);

        var service = new WaitlistService(
            repo.Object,
            Mock.Of<IClassTypeRepository>(),
            Mock.Of<ITrainerRepository>(),
            members.Object,
            Mock.Of<IUnitOfWork>(),
            Mock.Of<IBookingEventPublisher>(),
            clock);

        var result = await service.JoinWaitlistAsync(session.Id, member.Id);

        Assert.Equal("Waitlisted", result.Status);
        Assert.Equal(new DateOnly(2026, 12, 24), checkedDate);
    }

    [Fact]
    public async Task Moc4_ThreeStageVerification_WaitlistPromotion_EmailAndQrCheckIn_KeepsSeatAndWaitlistIntact()
    {
        // Kịch bản chuẩn Người B · Mốc 4:
        // Buổi Yoga lúc 18:00 (+07:00) ngày 27/12/2026, sức chứa 1 chỗ.
        // An đặt chỗ cuối; Bình vào hàng chờ #1; Chi vào hàng chờ #2.
        var startsAt = new DateTimeOffset(2026, 12, 27, 18, 0, 0, TimeSpan.FromHours(7)).ToUniversalTime();
        var endsAt = startsAt.AddHours(1);
        var clock = new AdjustableClock(startsAt.AddHours(-3)); // 15:00 (+07:00)

        var classType = new ClassType { Id = Guid.NewGuid(), Name = "Yoga Cơ Bản", Slug = "yoga-co-ban" };
        var trainer = new Trainer { Id = Guid.NewGuid(), MemberId = Guid.NewGuid(), FullName = "HLV Mai Hương", Slug = "hlv-mai-huong" };
        var session = new ClassSession
        {
            Id = Guid.NewGuid(),
            ClassTypeId = classType.Id,
            TrainerId = trainer.Id,
            RoomName = "Phòng Studio A",
            StartsAt = startsAt,
            EndsAt = endsAt,
            Capacity = 1
        };

        var an = new Member { Id = Guid.NewGuid(), FullName = "Nguyễn Văn An", Email = "an.nguyen@gymhub.vn", PasswordHash = "h", Role = UserRole.Member };
        var binh = new Member { Id = Guid.NewGuid(), FullName = "Trần Thị Bình", Email = "binh.tran@gymhub.vn", PasswordHash = "h", Role = UserRole.Member };
        var chi = new Member { Id = Guid.NewGuid(), FullName = "Lê Minh Chi", Email = "chi.le@gymhub.vn", PasswordHash = "h", Role = UserRole.Member };
        var memberMap = new Dictionary<Guid, Member> { [an.Id] = an, [binh.Id] = binh, [chi.Id] = chi };

        var bookings = new List<Booking>
        {
            new() { Id = Guid.NewGuid(), SessionId = session.Id, MemberId = an.Id, Status = BookingStatus.Booked, BookedAt = clock.Now.AddMinutes(-20), UpdatedAt = clock.Now.AddMinutes(-20) },
            new() { Id = Guid.NewGuid(), SessionId = session.Id, MemberId = binh.Id, Status = BookingStatus.Waitlisted, BookedAt = clock.Now.AddMinutes(-10), UpdatedAt = clock.Now.AddMinutes(-10) },
            new() { Id = Guid.NewGuid(), SessionId = session.Id, MemberId = chi.Id, Status = BookingStatus.Waitlisted, BookedAt = clock.Now.AddMinutes(-5), UpdatedAt = clock.Now.AddMinutes(-5) }
        };
        var checkIns = new List<CheckIn>();

        var waitlistRepo = new Mock<IWaitlistRepository>();
        waitlistRepo.Setup(r => r.ExecuteInTransactionAsync(
                It.IsAny<Func<CancellationToken, Task<WaitlistPromotionResultDto>>>(),
                It.IsAny<CancellationToken>()))
            .Returns((Func<CancellationToken, Task<WaitlistPromotionResultDto>> fn, CancellationToken ct) => fn(ct));
        waitlistRepo.Setup(r => r.GetSessionForUpdateAsync(session.Id, It.IsAny<CancellationToken>())).ReturnsAsync(session);
        waitlistRepo.Setup(r => r.CountActiveBookingsAsync(session.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(() => bookings.Count(b => b.SessionId == session.Id && b.Status is BookingStatus.Booked or BookingStatus.CheckedIn));
        waitlistRepo.Setup(r => r.GetWaitlistQueueAsync(session.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(() => bookings.Where(b => b.SessionId == session.Id && b.Status == BookingStatus.Waitlisted).OrderBy(b => b.BookedAt).ThenBy(b => b.Id).ToList());
        waitlistRepo.Setup(r => r.GetMembersByIdsAsync(It.IsAny<IEnumerable<Guid>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((IEnumerable<Guid> ids, CancellationToken _) => ids.Distinct().Where(memberMap.ContainsKey).ToDictionary(id => id, id => memberMap[id]));
        waitlistRepo.Setup(r => r.HasActiveMembershipOnAsync(It.IsAny<Guid>(), It.IsAny<DateOnly>(), It.IsAny<CancellationToken>())).ReturnsAsync(true);
        waitlistRepo.Setup(r => r.HasOverlappingActiveBookingAsync(It.IsAny<Guid>(), It.IsAny<DateTimeOffset>(), It.IsAny<DateTimeOffset>(), It.IsAny<Guid>(), It.IsAny<CancellationToken>())).ReturnsAsync(false);

        var classTypeRepo = new Mock<IClassTypeRepository>();
        classTypeRepo.Setup(r => r.GetByIdAsync(classType.Id, It.IsAny<CancellationToken>())).ReturnsAsync(classType);

        var reportRepo = new Mock<IAdminReportRepository>();
        reportRepo.Setup(r => r.GetAttendanceReportAsync(null, null, It.IsAny<CancellationToken>()))
            .ReturnsAsync(() =>
            {
                var booked = bookings.Count(b => b.Status == BookingStatus.Booked);
                var waitlisted = bookings.Count(b => b.Status == BookingStatus.Waitlisted);
                var checkedIn = bookings.Count(b => b.Status == BookingStatus.CheckedIn);
                var noShow = bookings.Count(b => b.Status == BookingStatus.NoShow);
                var cancelled = bookings.Count(b => b.Status == BookingStatus.Cancelled);
                var fillRate = Math.Round((double)(booked + checkedIn) / session.Capacity * 100.0, 1);
                return
                [
                    new ClassAttendanceReportItemDto(classType.Id, classType.Name, classType.Slug, 1, session.Capacity, booked, waitlisted, checkedIn, noShow, cancelled, fillRate)
                ];
            });

        var emailSender = new CapturingEmailSender();
        var logStore = new NotificationLogStore();
        var processor = new BookingNotificationProcessor(emailSender, logStore, clock, NullLogger<BookingNotificationProcessor>.Instance);
        var publisher = new DirectPublisher(processor);

        var waitlistService = new WaitlistService(
            waitlistRepo.Object,
            classTypeRepo.Object,
            Mock.Of<ITrainerRepository>(),
            Mock.Of<IMemberRepository>(),
            Mock.Of<IUnitOfWork>(),
            publisher,
            clock);
        var reportService = new AdminReportService(reportRepo.Object);

        var qrStore = new InMemoryQrStore(clock);
        var checkInRepo = new Mock<ICheckInRepository>();
        checkInRepo.Setup(r => r.RecordAsync(It.IsAny<Guid>(), It.IsAny<string>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Guid memberId, string fingerprint, DateTimeOffset now, CancellationToken _) =>
            {
                var match = bookings.FirstOrDefault(b =>
                    b.MemberId == memberId && b.SessionId == session.Id
                    && b.Status is BookingStatus.Booked or BookingStatus.CheckedIn
                    && session.StartsAt >= now.AddMinutes(-15) && session.StartsAt <= now.AddMinutes(15));
                if (match is not null && match.Status == BookingStatus.Booked)
                {
                    match.Status = BookingStatus.CheckedIn;
                    match.UpdatedAt = now;
                }
                checkIns.Add(new CheckIn { MemberId = memberId, BookingId = match?.Id, CheckedInAt = now, QrToken = fingerprint });
                return new CheckInResult(memberMap[memberId].FullName, match is not null, match is not null ? classType.Name : null, now, "OK");
            });
        var checkInService = new CheckInService(qrStore, checkInRepo.Object, clock);

        // === THỜI ĐIỂM 1: Trước khi An huỷ ===
        var stage1Waitlist = await waitlistService.GetSessionWaitlistAsync(session.Id, binh.Id, includeMemberDetails: true);
        var stage1Report = await reportService.GetAttendanceReportAsync();
        Assert.Equal(1, stage1Waitlist.BookedCount);
        Assert.Equal(2, stage1Waitlist.WaitlistCount);
        Assert.Equal(1, stage1Waitlist.MyPosition);
        Assert.Equal(100.0, stage1Report.OverallFillRate);
        Assert.Empty(emailSender.SentMessages);

        // === THỜI ĐIỂM 2: An huỷ đúng hạn lúc 16:00 (đúng 2 giờ trước giờ học) ===
        clock.Now = startsAt.AddHours(-2);
        bookings[0].Status = BookingStatus.Cancelled;
        bookings[0].UpdatedAt = clock.Now;

        var promotion = await waitlistService.PromoteNextFromWaitlistAsync(session.Id);
        Assert.True(promotion.Promoted);
        Assert.Equal(binh.Id, promotion.MemberId);
        Assert.Equal(bookings[1].Id, promotion.BookingId);
        Assert.Equal(BookingStatus.Booked, bookings[1].Status);
        Assert.Equal(BookingStatus.Waitlisted, bookings[2].Status);

        // Đối chiếu đúng người được nhận chỗ == người nhận email + chống gửi trùng bằng EventId
        Assert.Single(emailSender.SentMessages);
        Assert.Equal(binh.Email, emailSender.SentMessages[0].ToEmail);
        Assert.Contains(bookings[1].Id.ToString(), emailSender.SentMessages[0].BodyText);
        Assert.False(await processor.ProcessAsync(publisher.PublishedEvents[0]));
        Assert.Single(emailSender.SentMessages);

        // Thử gọi đôn hàng chờ lần 2 khi lớp đã đủ 1/1 -> không đôn Chi, không gửi thêm email
        var duplicatePromote = await waitlistService.PromoteNextFromWaitlistAsync(session.Id);
        Assert.False(duplicatePromote.Promoted);
        Assert.Equal(BookingStatus.Waitlisted, bookings[2].Status);
        Assert.Single(emailSender.SentMessages);

        // === THỜI ĐIỂM 3: Lễ tân quét QR của Bình trong cửa sổ ±15 phút (17:55) ===
        clock.Now = startsAt.AddMinutes(-5);
        var qr = await checkInService.IssueAsync(binh.Id);
        var scanResult = await checkInService.ScanAsync(qr.Token, default);

        Assert.NotNull(scanResult);
        Assert.True(scanResult!.BookingUpdated);
        Assert.Equal(BookingStatus.CheckedIn, bookings[1].Status);
        Assert.Single(checkIns);
        Assert.Equal(bookings[1].Id, checkIns[0].BookingId);

        // Quét lại cùng mã QR phải bị từ chối (410)
        Assert.Null(await checkInService.ScanAsync(qr.Token, default));

        // Kiểm tra lại Lịch, Hàng chờ, Email và Báo cáo sau khi Bình check-in:
        // Bình đã CheckedIn vẫn chiếm 1/1 chỗ -> Chi vẫn Waitlisted #1, KHÔNG nhận email báo có chỗ!
        var stage3Waitlist = await waitlistService.GetSessionWaitlistAsync(session.Id, chi.Id, includeMemberDetails: true);
        var stage3Report = await reportService.GetAttendanceReportAsync();
        Assert.Equal(1, stage3Waitlist.BookedCount);
        Assert.Equal(1, stage3Waitlist.WaitlistCount);
        Assert.Equal(1, stage3Waitlist.MyPosition);
        Assert.Equal(BookingStatus.Waitlisted, bookings[2].Status);
        Assert.Single(emailSender.SentMessages);
        Assert.Single(logStore.GetRecent());

        Assert.Equal(0, stage3Report.TotalBooked);
        Assert.Equal(1, stage3Report.TotalCheckedIn);
        Assert.Equal(1, stage3Report.TotalWaitlisted);
        Assert.Equal(100.0, stage3Report.OverallFillRate);
    }

    [PostgresFact]
    public async Task Postgres_Moc4_CancelTriggersWaitlistPromotion_EmailAndQrCheckIn_AndCompleteKeepsCheckedIn()
    {
        var baseConn = Environment.GetEnvironmentVariable("GYMHUB_TEST_POSTGRES")!;
        var builder = new NpgsqlConnectionStringBuilder(baseConn)
        {
            Database = "gymhub_moc4_e2e_" + Guid.NewGuid().ToString("N"),
            Pooling = false
        };
        var connectionString = builder.ConnectionString;

        GymHubDbContext OpenDb()
        {
            var options = new DbContextOptionsBuilder<GymHubDbContext>();
            GymHubDbContextConfiguration.ConfigureNpgsql(options, connectionString);
            return new GymHubDbContext(options.Options);
        }

        try
        {
            await using (var setupDb = OpenDb())
            {
                await setupDb.Database.MigrateAsync();
                var hasher = new Mock<IPasswordHasher>();
                hasher.Setup(h => h.Hash(It.IsAny<string>())).Returns("test-hash");
                await GymHubDataSeeder.SeedAsync(setupDb, hasher.Object);

                // Kích hoạt gói tập cho cả An (101), Bình (102) và Chi (103); sức chứa buổi 601 = 1
                await setupDb.Memberships
                    .Where(m => m.MemberId == SeedId(101) || m.MemberId == SeedId(102) || m.MemberId == SeedId(103))
                    .ExecuteUpdateAsync(u => u
                        .SetProperty(m => m.Status, MembershipStatus.Active)
                        .SetProperty(m => m.StartDate, new DateOnly(2026, 12, 1))
                        .SetProperty(m => m.EndDate, new DateOnly(2027, 1, 31)));

                await setupDb.ClassSessions
                    .Where(s => s.Id == SeedId(601))
                    .ExecuteUpdateAsync(u => u.SetProperty(s => s.Capacity, 1));
            }

            DateTimeOffset sessionStart;
            DateTimeOffset sessionEnd;
            await using (var readDb = OpenDb())
            {
                var ses = await readDb.ClassSessions.SingleAsync(s => s.Id == SeedId(601));
                sessionStart = ses.StartsAt;
                sessionEnd = ses.EndsAt;
            }

            var clock = new AdjustableClock(sessionStart.AddHours(-4));
            var emailSender = new CapturingEmailSender();
            var logStore = new NotificationLogStore();
            var processor = new BookingNotificationProcessor(emailSender, logStore, clock, NullLogger<BookingNotificationProcessor>.Instance);
            var publisher = new DirectPublisher(processor);

            BookingService CreateBookingService(GymHubDbContext db)
            {
                var waitlistService = new WaitlistService(
                    new WaitlistRepository(db),
                    new ClassTypeRepository(db),
                    new TrainerRepository(db),
                    new MemberRepository(db),
                    db,
                    publisher,
                    clock);
                return new BookingService(db, clock, waitlistService);
            }

            // Thời điểm 1: An đặt chỗ cuối; Bình vào hàng chờ #1; Chi vào hàng chờ #2
            BookingResult anBooking;
            BookingResult binhBooking;
            BookingResult chiBooking;
            await using (var db = OpenDb())
            {
                var svc = CreateBookingService(db);
                anBooking = await svc.Book(SeedId(101), SeedId(601), joinWaitlist: false, default);
                clock.Now = clock.Now.AddMinutes(1);
                binhBooking = await svc.Book(SeedId(102), SeedId(601), joinWaitlist: true, default);
                clock.Now = clock.Now.AddMinutes(1);
                chiBooking = await svc.Book(SeedId(103), SeedId(601), joinWaitlist: true, default);
            }

            Assert.Equal("Booked", anBooking.Status);
            Assert.Equal("Waitlisted", binhBooking.Status);
            Assert.Equal("Waitlisted", chiBooking.Status);
            Assert.Empty(emailSender.SentMessages);

            // Ca ngược: An huỷ muộn (còn 1 giờ 59 phút) -> 400, Bình vẫn Waitlisted, không gửi email
            clock.Now = sessionStart.AddHours(-2).AddMinutes(1);
            await using (var db = OpenDb())
            {
                await Assert.ThrowsAsync<DomainException>(() =>
                    CreateBookingService(db).Cancel(SeedId(101), anBooking.BookingId, default));
            }
            Assert.Empty(emailSender.SentMessages);

            // Thời điểm 2: An huỷ đúng hạn (đúng 2 giờ trước giờ học) -> tự động đôn Bình + gửi 1 email
            clock.Now = sessionStart.AddHours(-2);
            await using (var db = OpenDb())
            {
                var cancelled = await CreateBookingService(db).Cancel(SeedId(101), anBooking.BookingId, default);
                Assert.Equal("Cancelled", cancelled.Status);
                // Gửi lại yêu cầu huỷ lần 2 (idempotent) -> không đôn Chi, không gửi thêm email
                var replayed = await CreateBookingService(db).Cancel(SeedId(101), anBooking.BookingId, default);
                Assert.Equal("Cancelled", replayed.Status);
            }

            Assert.Single(emailSender.SentMessages);
            Assert.Equal("binh.tran@gymhub.vn", emailSender.SentMessages[0].ToEmail);

            await using (var verifyDb = OpenDb())
            {
                var binhRow = await verifyDb.Bookings.SingleAsync(b => b.Id == binhBooking.BookingId);
                var chiRow = await verifyDb.Bookings.SingleAsync(b => b.Id == chiBooking.BookingId);
                Assert.Equal(BookingStatus.Booked, binhRow.Status);
                Assert.Equal(BookingStatus.Waitlisted, chiRow.Status);
            }

            // Thời điểm 3: Lễ tân quét QR của Bình trong cửa sổ ±15 phút
            clock.Now = sessionStart.AddMinutes(-5);
            var qrStore = new InMemoryQrStore(clock);
            await using (var checkInDb = OpenDb())
            {
                var checkInSvc = new CheckInService(qrStore, new CheckInRepository(checkInDb), clock);
                var qr = await checkInSvc.IssueAsync(SeedId(102));
                var scan = await checkInSvc.ScanAsync(qr.Token, default);
                Assert.NotNull(scan);
                Assert.True(scan!.BookingUpdated);
                Assert.Null(await checkInSvc.ScanAsync(qr.Token, default));
            }

            // Đối chiếu Lịch, Hàng chờ, Email và Báo cáo Admin trên PostgreSQL thật
            await using (var auditDb = OpenDb())
            {
                var sessionView = Assert.Single(await new SessionQueries(auditDb).List(null, null, null, null, null, SeedId(601), default));
                Assert.Equal(1, sessionView.BookedCount);

                var chiRow = await auditDb.Bookings.SingleAsync(b => b.Id == chiBooking.BookingId);
                Assert.Equal(BookingStatus.Waitlisted, chiRow.Status);
                Assert.Single(emailSender.SentMessages);

                var report = await new AdminReportService(new AdminReportRepository(auditDb)).GetAttendanceReportAsync();
                var yogaRow = Assert.Single(report.Items, x => x.ClassTypeSlug == "yoga-co-ban");
                Assert.Equal(0, yogaRow.Booked);
                Assert.Equal(1, yogaRow.CheckedIn);
                Assert.Equal(1, yogaRow.Waitlisted);
                Assert.Equal(1, yogaRow.Cancelled);
                Assert.Equal(100.0, yogaRow.FillRate);
            }

            // HLV chốt buổi sau khi hết giờ -> Bình đã CheckedIn không bị tính NoShow
            clock.Now = sessionEnd.AddMinutes(5);
            await using (var completeDb = OpenDb())
            {
                await CreateBookingService(completeDb).Complete(SeedId(106), SeedId(601), default);
                var binhFinal = await completeDb.Bookings.AsNoTracking().SingleAsync(b => b.Id == binhBooking.BookingId);
                Assert.Equal(BookingStatus.CheckedIn, binhFinal.Status);
            }
        }
        finally
        {
            await using var cleanupDb = OpenDb();
            await cleanupDb.Database.EnsureDeletedAsync();
        }
    }

    private static string CombineTemplates(string prefix, string? actionTemplate)
    {
        if (string.IsNullOrWhiteSpace(actionTemplate))
        {
            return prefix.Trim('/');
        }

        if (actionTemplate.StartsWith('/') || actionTemplate.StartsWith("~/"))
        {
            return actionTemplate.TrimStart('~', '/');
        }

        return string.IsNullOrWhiteSpace(prefix)
            ? actionTemplate.Trim('/')
            : $"{prefix.Trim('/')}/{actionTemplate.Trim('/')}";
    }

    private static string NormalizeRouteTemplate(string template) =>
        Regex.Replace(template.Trim('/'), @"\{[^}]+\}", "{*}");
}
