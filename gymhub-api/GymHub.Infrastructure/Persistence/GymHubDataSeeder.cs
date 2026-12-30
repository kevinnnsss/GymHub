using GymHub.Application.Interfaces;
using GymHub.Domain.Entities;
using GymHub.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace GymHub.Infrastructure.Persistence;

public static class GymHubDataSeeder
{
    public const string DefaultDemoPassword = "GymHub@123";

    private static Guid Id(int number) => new($"00000000-0000-0000-0000-{number:D12}");

    public static async Task AddUpcomingDemoSessionsAsync(GymHubDbContext db, DateTimeOffset now)
    {
        var offset = TimeSpan.FromHours(7);
        var today = now.ToOffset(offset).Date;
        var templates = new[]
        {
            (Id(601), DayOfWeek.Thursday),
            (Id(602), DayOfWeek.Wednesday),
            (Id(603), DayOfWeek.Saturday)
        };
        foreach (var (templateId, weekday) in templates)
        {
            var template = await db.ClassSessions.FindAsync(templateId);
            if (template is null) continue;
            var daysAhead = ((int)weekday - (int)today.DayOfWeek + 7) % 7;
            var localStart = today.AddDays(daysAhead) + template.StartsAt.ToOffset(offset).TimeOfDay;
            var start = new DateTimeOffset(localStart, offset).ToUniversalTime();
            if (start < now) start = start.AddDays(7);
            for (var week = 0; week < 2; week++, start = start.AddDays(7))
            {
                var end = start + (template.EndsAt - template.StartsAt);
                if (await db.ClassSessions.AnyAsync(s =>
                    (s.TrainerId == template.TrainerId || s.RoomName == template.RoomName)
                    && s.StartsAt < end && s.EndsAt > start)) continue;
                db.ClassSessions.Add(new ClassSession
                {
                    Id = Guid.NewGuid(),
                    ClassTypeId = template.ClassTypeId,
                    TrainerId = template.TrainerId,
                    RoomName = template.RoomName,
                    Capacity = template.Capacity,
                    StartsAt = start,
                    EndsAt = end
                });
            }
        }
        await db.SaveChangesAsync();
    }

    public static async Task SeedAsync(
        GymHubDbContext db,
        IPasswordHasher passwordHasher,
        CancellationToken ct = default)
    {
        if (await db.Members.AnyAsync(ct))
        {
            return;
        }

        // Băm mật khẩu mẫu bằng Argon2id thực tế cho toàn bộ tài khoản demo 3 vai trò
        var defaultHash = passwordHasher.Hash(DefaultDemoPassword);
        var baseCreatedAt = new DateTimeOffset(2026, 11, 1, 1, 0, 0, TimeSpan.Zero);

        var members = new[]
        {
            new Member
            {
                Id = Id(101),
                FullName = "Nguyễn Văn An",
                Email = "an.nguyen@gymhub.vn",
                PasswordHash = defaultHash,
                Phone = "0901000001",
                Role = UserRole.Member,
                CreatedAt = baseCreatedAt
            },
            new Member
            {
                Id = Id(102),
                FullName = "Trần Thị Bình",
                Email = "binh.tran@gymhub.vn",
                PasswordHash = defaultHash,
                Phone = "0901000002",
                Role = UserRole.Member,
                CreatedAt = baseCreatedAt
            },
            new Member
            {
                Id = Id(103),
                FullName = "Lê Minh Chi",
                Email = "chi.le@gymhub.vn",
                PasswordHash = defaultHash,
                Phone = "0901000003",
                Role = UserRole.Member,
                CreatedAt = baseCreatedAt
            },
            new Member
            {
                Id = Id(104),
                FullName = "Phạm Quốc Dũng",
                Email = "dung.pham@gymhub.vn",
                PasswordHash = defaultHash,
                Phone = "0901000004",
                Role = UserRole.Member,
                CreatedAt = baseCreatedAt
            },
            new Member
            {
                Id = Id(105),
                FullName = "Võ Minh Hà",
                Email = "ha.vo@gymhub.vn",
                PasswordHash = defaultHash,
                Phone = "0901000005",
                Role = UserRole.Member,
                CreatedAt = baseCreatedAt
            },
            new Member
            {
                Id = Id(106),
                FullName = "HLV Mai Hương",
                Email = "huong@gymhub.vn",
                PasswordHash = defaultHash,
                Role = UserRole.Trainer,
                CreatedAt = baseCreatedAt
            },
            new Member
            {
                Id = Id(107),
                FullName = "HLV Hoàng Nam",
                Email = "nam@gymhub.vn",
                PasswordHash = defaultHash,
                Role = UserRole.Trainer,
                CreatedAt = baseCreatedAt
            },
            new Member
            {
                Id = Id(108),
                FullName = "HLV Khánh Linh",
                Email = "linh@gymhub.vn",
                PasswordHash = defaultHash,
                Role = UserRole.Trainer,
                CreatedAt = baseCreatedAt
            },
            new Member
            {
                Id = Id(109),
                FullName = "Quản Trị Viên",
                Email = "admin@gymhub.vn",
                PasswordHash = defaultHash,
                Phone = "0909999999",
                Role = UserRole.Admin,
                CreatedAt = baseCreatedAt
            }
        };

        var plans = new[]
        {
            new MembershipPlan
            {
                Id = Id(201),
                Name = "Gói 1 Tháng Cơ Bản",
                DurationDays = 30,
                Price = 500000,
                Description = "Tập không giới hạn phòng gym và 12 lớp nhóm/tháng"
            },
            new MembershipPlan
            {
                Id = Id(202),
                Name = "Gói 3 Tháng Tiết Kiệm",
                DurationDays = 90,
                Price = 1350000,
                Description = "Tiết kiệm 10%, tham gia mọi lớp nhóm"
            },
            new MembershipPlan
            {
                Id = Id(203),
                Name = "Gói 12 Tháng VIP",
                DurationDays = 365,
                Price = 4800000,
                Description = "Ưu tiên đặt lớp, miễn phí tủ đồ và xông hơi"
            }
        };

        var memberships = new[]
        {
            new Membership
            {
                Id = Id(301),
                MemberId = Id(105),
                PlanId = Id(201),
                StartDate = new DateOnly(2026, 12, 10),
                EndDate = new DateOnly(2027, 1, 8),
                FinalPrice = 500000,
                Status = MembershipStatus.Active,
                CreatedAt = new DateTimeOffset(2026, 12, 9, 17, 0, 0, TimeSpan.Zero)
            },
            new Membership
            {
                Id = Id(302),
                MemberId = Id(104),
                PlanId = Id(201),
                StartDate = new DateOnly(2026, 11, 18),
                EndDate = new DateOnly(2026, 12, 17),
                FinalPrice = 500000,
                Status = MembershipStatus.Expired,
                CreatedAt = new DateTimeOffset(2026, 11, 17, 17, 0, 0, TimeSpan.Zero)
            },
            new Membership
            {
                Id = Id(303),
                MemberId = Id(103),
                PlanId = Id(201),
                StartDate = new DateOnly(2026, 12, 18),
                EndDate = new DateOnly(2027, 1, 16),
                FinalPrice = 500000,
                Status = MembershipStatus.PendingPayment,
                CreatedAt = new DateTimeOffset(2026, 12, 17, 17, 0, 0, TimeSpan.Zero)
            },
            new Membership
            {
                Id = Id(304),
                MemberId = Id(101),
                PlanId = Id(201),
                StartDate = new DateOnly(2026, 12, 13),
                EndDate = new DateOnly(2027, 1, 11),
                FinalPrice = 400000,
                Status = MembershipStatus.Active,
                CreatedAt = new DateTimeOffset(2026, 12, 12, 17, 0, 0, TimeSpan.Zero)
            },
            new Membership
            {
                Id = Id(305),
                MemberId = Id(102),
                PlanId = Id(202),
                StartDate = new DateOnly(2026, 12, 8),
                EndDate = new DateOnly(2027, 3, 7),
                FinalPrice = 1350000,
                Status = MembershipStatus.Active,
                CreatedAt = new DateTimeOffset(2026, 12, 7, 17, 0, 0, TimeSpan.Zero)
            }
        };

        var trainers = new[]
        {
            new Trainer
            {
                Id = Id(401),
                MemberId = Id(106),
                FullName = "HLV Mai Hương",
                Slug = "hlv-mai-huong",
                Specialty = "Yoga & Hồi phục"
            },
            new Trainer
            {
                Id = Id(402),
                MemberId = Id(107),
                FullName = "HLV Hoàng Nam",
                Slug = "hlv-hoang-nam",
                Specialty = "HIIT & Cardio Đốt Mỡ"
            },
            new Trainer
            {
                Id = Id(403),
                MemberId = Id(108),
                FullName = "HLV Khánh Linh",
                Slug = "hlv-khanh-linh",
                Specialty = "Pilates & Core"
            }
        };

        var classTypes = new[]
        {
            new ClassType
            {
                Id = Id(501),
                Name = "Yoga Cơ Bản",
                Slug = "yoga-co-ban",
                Description = "Phù hợp người mới, giãn cơ và giảm stress"
            },
            new ClassType
            {
                Id = Id(502),
                Name = "HIIT Đốt Mỡ",
                Slug = "hiit-dot-mo",
                Description = "Cường độ cao ngắt quãng 45 phút"
            },
            new ClassType
            {
                Id = Id(503),
                Name = "Pilates Core",
                Slug = "pilates-core",
                Description = "Tăng độ dẻo dai và sức mạnh cơ lõi"
            }
        };

        var sessions = new[]
        {
            new ClassSession
            {
                Id = Id(601),
                ClassTypeId = Id(501),
                TrainerId = Id(401),
                RoomName = "Phòng Studio A",
                StartsAt = new DateTimeOffset(2026, 12, 24, 8, 30, 0, TimeSpan.Zero),
                EndsAt = new DateTimeOffset(2026, 12, 24, 9, 30, 0, TimeSpan.Zero),
                Capacity = 15
            },
            new ClassSession
            {
                Id = Id(602),
                ClassTypeId = Id(502),
                TrainerId = Id(402),
                RoomName = "Phòng Cardio B",
                StartsAt = new DateTimeOffset(2026, 12, 25, 12, 30, 0, TimeSpan.Zero),
                EndsAt = new DateTimeOffset(2026, 12, 25, 13, 15, 0, TimeSpan.Zero),
                Capacity = 2
            },
            new ClassSession
            {
                Id = Id(603),
                ClassTypeId = Id(503),
                TrainerId = Id(403),
                RoomName = "Phòng Studio A",
                StartsAt = new DateTimeOffset(2026, 12, 26, 8, 30, 0, TimeSpan.Zero),
                EndsAt = new DateTimeOffset(2026, 12, 26, 9, 30, 0, TimeSpan.Zero),
                Capacity = 12
            }
        };

        await db.Members.AddRangeAsync(members, ct);
        await db.MembershipPlans.AddRangeAsync(plans, ct);
        await db.Memberships.AddRangeAsync(memberships, ct);
        await db.Trainers.AddRangeAsync(trainers, ct);
        await db.ClassTypes.AddRangeAsync(classTypes, ct);
        await db.ClassSessions.AddRangeAsync(sessions, ct);
        await db.SaveChangesAsync(ct);
    }
}
