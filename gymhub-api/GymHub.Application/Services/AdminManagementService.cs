using System.Globalization;
using System.Net.Mail;
using System.Text;
using System.Text.RegularExpressions;
using GymHub.Application.DTOs.Admin;
using GymHub.Application.Interfaces;
using GymHub.Domain.Entities;
using GymHub.Domain.Enums;
using GymHub.Domain.Exceptions;

namespace GymHub.Application.Services;

public interface IAdminManagementService
{
    Task<IReadOnlyList<AdminTrainerDto>> GetTrainersAsync(CancellationToken ct = default);
    Task<AdminTrainerDto> CreateTrainerAsync(CreateTrainerRequest request, CancellationToken ct = default);
    Task<AdminTrainerDto> UpdateTrainerAsync(Guid trainerId, UpdateTrainerRequest request, CancellationToken ct = default);

    Task<IReadOnlyList<AdminAccountDto>> GetAccountsAsync(CancellationToken ct = default);
    Task<AdminAccountDto> CreateAccountAsync(CreateAccountRequest request, CancellationToken ct = default);
    Task<AdminAccountDto> UpdateAccountAsync(Guid accountId, Guid currentAdminId, UpdateAccountRequest request, CancellationToken ct = default);
    Task<AdminAccountDto> UpdateBookingLockAsync(Guid accountId, Guid currentAdminId, UpdateBookingLockRequest request, CancellationToken ct = default);
    Task ResetPasswordAsync(Guid accountId, ResetPasswordRequest request, CancellationToken ct = default);
}

public sealed partial class AdminManagementService(
    IMemberRepository memberRepository,
    ITrainerRepository trainerRepository,
    IRefreshTokenRepository refreshTokenRepository,
    IPasswordHasher passwordHasher,
    IUnitOfWork unitOfWork,
    TimeProvider? timeProvider = null) : IAdminManagementService
{
    private readonly TimeProvider _clock = timeProvider ?? TimeProvider.System;

    public async Task<IReadOnlyList<AdminTrainerDto>> GetTrainersAsync(CancellationToken ct = default)
    {
        var trainers = await trainerRepository.GetAllAsync(ct);
        var members = await memberRepository.GetAllAsync(ct);
        var memberById = members.ToDictionary(m => m.Id);

        var (weekStartUtc, weekEndUtc) = GetCurrentWeekWindowUtc(_clock.GetUtcNow());
        var weeklyCounts = await trainerRepository.GetWeeklySessionCountsAsync(weekStartUtc, weekEndUtc, ct);

        return trainers
            .Where(t => memberById.TryGetValue(t.MemberId, out var m) && m.Role == UserRole.Trainer)
            .OrderBy(t => t.FullName, StringComparer.OrdinalIgnoreCase)
            .Select(t =>
            {
                var m = memberById[t.MemberId];
                return ToTrainerDto(t, m, weeklyCounts.GetValueOrDefault(t.Id, 0));
            })
            .ToList();
    }

    public async Task<AdminTrainerDto> CreateTrainerAsync(CreateTrainerRequest request, CancellationToken ct = default)
    {
        var mode = (request.Mode ?? "new").Trim().ToLowerInvariant();
        var specialty = NormalizeOptional(request.Specialty, 150);
        if (string.IsNullOrWhiteSpace(specialty))
        {
            throw new DomainException("Vui lòng nhập chuyên môn của huấn luyện viên.");
        }

        var bio = NormalizeOptional(request.Bio, 1000);
        var now = _clock.GetUtcNow();

        Member member;
        if (mode == "promote")
        {
            if (!request.MemberId.HasValue || request.MemberId.Value == Guid.Empty)
            {
                throw new DomainException("Vui lòng chọn tài khoản hội viên cần nâng cấp.");
            }

            member = await memberRepository.GetByIdAsync(request.MemberId.Value, ct)
                ?? throw new NotFoundDomainException("Không tìm thấy tài khoản hội viên.");

            if (member.Role == UserRole.Trainer)
            {
                throw new ConflictException("Tài khoản này đã là huấn luyện viên.");
            }

            if (member.Role == UserRole.Admin)
            {
                throw new DomainException("Không thể nâng cấp tài khoản Quản trị viên bằng chức năng này.");
            }

            member.Role = UserRole.Trainer;

            var existingProfile = await trainerRepository.GetByMemberIdForUpdateAsync(member.Id, ct);
            var slug = await ResolveUniqueSlugAsync(request.Slug, member.FullName, existingProfile?.Id, ct);

            if (existingProfile is not null)
            {
                existingProfile.FullName = member.FullName;
                existingProfile.Slug = slug;
                existingProfile.Specialty = specialty;
                existingProfile.Bio = bio;
                await unitOfWork.SaveChangesAsync(ct);
                return ToTrainerDto(existingProfile, member, 0);
            }

            var promotedTrainer = new Trainer
            {
                Id = Guid.NewGuid(),
                MemberId = member.Id,
                FullName = member.FullName,
                Slug = slug,
                Specialty = specialty,
                Bio = bio
            };
            await trainerRepository.AddAsync(promotedTrainer, ct);
            await unitOfWork.SaveChangesAsync(ct);
            return ToTrainerDto(promotedTrainer, member, 0);
        }

        if (mode != "new")
        {
            throw new DomainException("Chế độ tạo huấn luyện viên không hợp lệ (hỗ trợ 'new' hoặc 'promote').");
        }

        var fullName = ValidateFullName(request.FullName);
        var email = NormalizeAndValidateEmail(request.Email);
        var phone = NormalizeOptional(request.Phone, 20);
        ValidatePassword(request.Password);

        if (await memberRepository.ExistsByEmailAsync(email, ct))
        {
            throw new ConflictException("Email này đã tồn tại trong hệ thống.");
        }

        var newSlug = await ResolveUniqueSlugAsync(request.Slug, fullName, null, ct);

        member = new Member
        {
            Id = Guid.NewGuid(),
            FullName = fullName,
            Email = email,
            Phone = phone,
            PasswordHash = passwordHasher.Hash(request.Password!),
            Role = UserRole.Trainer,
            CreatedAt = now
        };

        var trainer = new Trainer
        {
            Id = Guid.NewGuid(),
            MemberId = member.Id,
            FullName = fullName,
            Slug = newSlug,
            Specialty = specialty,
            Bio = bio
        };

        await memberRepository.AddAsync(member, ct);
        await trainerRepository.AddAsync(trainer, ct);
        await unitOfWork.SaveChangesAsync(ct);

        return ToTrainerDto(trainer, member, 0);
    }

    public async Task<AdminTrainerDto> UpdateTrainerAsync(
        Guid trainerId,
        UpdateTrainerRequest request,
        CancellationToken ct = default)
    {
        var trainer = await trainerRepository.GetByIdForUpdateAsync(trainerId, ct)
            ?? throw new NotFoundDomainException("Không tìm thấy hồ sơ huấn luyện viên.");

        var member = await memberRepository.GetByIdAsync(trainer.MemberId, ct)
            ?? throw new NotFoundDomainException("Không tìm thấy tài khoản liên kết của huấn luyện viên.");

        var fullName = ValidateFullName(request.FullName);
        var specialty = NormalizeOptional(request.Specialty, 150);
        if (string.IsNullOrWhiteSpace(specialty))
        {
            throw new DomainException("Vui lòng nhập chuyên môn của huấn luyện viên.");
        }

        var slug = await ResolveUniqueSlugAsync(request.Slug, fullName, trainer.Id, ct);

        trainer.FullName = fullName;
        trainer.Slug = slug;
        trainer.Specialty = specialty;
        trainer.Bio = NormalizeOptional(request.Bio, 1000);

        member.FullName = fullName;
        member.Phone = NormalizeOptional(request.Phone, 20);

        await unitOfWork.SaveChangesAsync(ct);

        var (weekStartUtc, weekEndUtc) = GetCurrentWeekWindowUtc(_clock.GetUtcNow());
        var counts = await trainerRepository.GetWeeklySessionCountsAsync(weekStartUtc, weekEndUtc, ct);
        return ToTrainerDto(trainer, member, counts.GetValueOrDefault(trainer.Id, 0));
    }

    public async Task<IReadOnlyList<AdminAccountDto>> GetAccountsAsync(CancellationToken ct = default)
    {
        var members = await memberRepository.GetAllAsync(ct);
        var trainers = await trainerRepository.GetAllAsync(ct);
        var trainerByMemberId = trainers.ToDictionary(t => t.MemberId);

        return members
            .Select(m =>
            {
                trainerByMemberId.TryGetValue(m.Id, out var trainer);
                return ToAccountDto(m, trainer);
            })
            .ToList();
    }

    public async Task<AdminAccountDto> CreateAccountAsync(CreateAccountRequest request, CancellationToken ct = default)
    {
        var fullName = ValidateFullName(request.FullName);
        var email = NormalizeAndValidateEmail(request.Email);
        var phone = NormalizeOptional(request.Phone, 20);
        var role = ParseRole(request.Role);
        ValidatePassword(request.Password);

        if (await memberRepository.ExistsByEmailAsync(email, ct))
        {
            throw new ConflictException("Email này đã tồn tại trong hệ thống.");
        }

        var now = _clock.GetUtcNow();
        var member = new Member
        {
            Id = Guid.NewGuid(),
            FullName = fullName,
            Email = email,
            Phone = phone,
            PasswordHash = passwordHasher.Hash(request.Password),
            Role = role,
            CreatedAt = now
        };

        await memberRepository.AddAsync(member, ct);

        Trainer? trainer = null;
        if (role == UserRole.Trainer)
        {
            var specialty = NormalizeOptional(request.Specialty, 150) ?? "Huấn luyện đa năng";
            var slug = await ResolveUniqueSlugAsync(null, fullName, null, ct);
            trainer = new Trainer
            {
                Id = Guid.NewGuid(),
                MemberId = member.Id,
                FullName = fullName,
                Slug = slug,
                Specialty = specialty,
                Bio = NormalizeOptional(request.Bio, 1000)
            };
            await trainerRepository.AddAsync(trainer, ct);
        }

        await unitOfWork.SaveChangesAsync(ct);
        return ToAccountDto(member, trainer);
    }

    public async Task<AdminAccountDto> UpdateAccountAsync(
        Guid accountId,
        Guid currentAdminId,
        UpdateAccountRequest request,
        CancellationToken ct = default)
    {
        var member = await memberRepository.GetByIdAsync(accountId, ct)
            ?? throw new NotFoundDomainException("Không tìm thấy tài khoản.");

        var fullName = ValidateFullName(request.FullName);
        var newRole = ParseRole(request.Role);

        if (accountId == currentAdminId && newRole != member.Role)
        {
            throw new DomainException("Không thể tự thay đổi vai trò của tài khoản đang đăng nhập.");
        }

        member.FullName = fullName;
        member.Phone = NormalizeOptional(request.Phone, 20);
        member.Role = newRole;

        var existingTrainer = await trainerRepository.GetByMemberIdForUpdateAsync(member.Id, ct);
        Trainer? resultTrainer = existingTrainer;

        if (newRole == UserRole.Trainer)
        {
            var specialty = NormalizeOptional(request.Specialty, 150)
                ?? existingTrainer?.Specialty
                ?? "Huấn luyện đa năng";
            var bio = NormalizeOptional(request.Bio, 1000) ?? existingTrainer?.Bio;

            if (existingTrainer is not null)
            {
                existingTrainer.FullName = fullName;
                existingTrainer.Specialty = specialty;
                existingTrainer.Bio = bio;
            }
            else
            {
                var slug = await ResolveUniqueSlugAsync(null, fullName, null, ct);
                resultTrainer = new Trainer
                {
                    Id = Guid.NewGuid(),
                    MemberId = member.Id,
                    FullName = fullName,
                    Slug = slug,
                    Specialty = specialty,
                    Bio = bio
                };
                await trainerRepository.AddAsync(resultTrainer, ct);
            }
        }
        else if (existingTrainer is not null)
        {
            if (!await trainerRepository.HasSessionsAsync(existingTrainer.Id, ct))
            {
                trainerRepository.Remove(existingTrainer);
                resultTrainer = null;
            }
        }

        await unitOfWork.SaveChangesAsync(ct);
        return ToAccountDto(member, resultTrainer);
    }

    public async Task<AdminAccountDto> UpdateBookingLockAsync(
        Guid accountId,
        Guid currentAdminId,
        UpdateBookingLockRequest request,
        CancellationToken ct = default)
    {
        if (accountId == currentAdminId)
        {
            throw new DomainException("Không thể khóa tài khoản quản trị đang đăng nhập.");
        }

        var member = await memberRepository.GetByIdAsync(accountId, ct)
            ?? throw new NotFoundDomainException("Không tìm thấy tài khoản.");

        if (request.Lock)
        {
            var days = request.Days ?? 7;
            if (days is < 1 or > 365)
            {
                throw new DomainException("Số ngày khóa đặt lịch phải từ 1 đến 365 ngày.");
            }

            member.LockBookingUntil(_clock.GetUtcNow().AddDays(days));
        }
        else
        {
            member.BookingLockedUntil = null;
        }

        await unitOfWork.SaveChangesAsync(ct);
        var trainer = await trainerRepository.GetByMemberIdAsync(member.Id, ct);
        return ToAccountDto(member, trainer);
    }

    public async Task ResetPasswordAsync(
        Guid accountId,
        ResetPasswordRequest request,
        CancellationToken ct = default)
    {
        ValidatePassword(request.NewPassword);

        var member = await memberRepository.GetByIdAsync(accountId, ct)
            ?? throw new NotFoundDomainException("Không tìm thấy tài khoản.");

        member.PasswordHash = passwordHasher.Hash(request.NewPassword);
        await refreshTokenRepository.RevokeAllActiveByMemberAsync(member.Id, _clock.GetUtcNow(), ct);
        await unitOfWork.SaveChangesAsync(ct);
    }

    private async Task<string> ResolveUniqueSlugAsync(
        string? rawSlug,
        string fallbackName,
        Guid? excludeTrainerId,
        CancellationToken ct)
    {
        var baseSlug = Slugify(string.IsNullOrWhiteSpace(rawSlug) ? fallbackName : rawSlug);
        if (string.IsNullOrWhiteSpace(baseSlug))
        {
            baseSlug = "trainer";
        }

        var candidate = baseSlug;
        var suffix = 2;
        while (await trainerRepository.ExistsBySlugAsync(candidate, excludeTrainerId, ct))
        {
            candidate = $"{baseSlug}-{suffix}";
            suffix++;
        }

        return candidate;
    }

    private static (DateTimeOffset StartUtc, DateTimeOffset EndUtc) GetCurrentWeekWindowUtc(DateTimeOffset nowUtc)
    {
        var vnOffset = TimeSpan.FromHours(7);
        var localNow = nowUtc.ToOffset(vnOffset);
        var diff = ((int)localNow.DayOfWeek + 6) % 7; // Monday = 0
        var monday = localNow.Date.AddDays(-diff);
        var start = new DateTimeOffset(monday, vnOffset).ToUniversalTime();
        return (start, start.AddDays(7));
    }

    private static AdminTrainerDto ToTrainerDto(Trainer t, Member m, int weeklySessions) =>
        new(t.Id, t.MemberId, t.FullName, m.Email, m.Phone, t.Slug, t.Specialty, t.Bio, weeklySessions);

    private static AdminAccountDto ToAccountDto(Member m, Trainer? t) =>
        new(m.Id, m.FullName, m.Email, m.Phone, m.Role.ToString(), m.BookingLockedUntil, m.CreatedAt,
            t?.Id, t?.Specialty, t?.Bio);

    private static string ValidateFullName(string? rawName)
    {
        var name = rawName?.Trim() ?? string.Empty;
        if (name.Length < 2 || name.Length > 120)
        {
            throw new DomainException("Họ tên phải từ 2 đến 120 ký tự.");
        }
        return name;
    }

    private static string NormalizeAndValidateEmail(string? rawEmail)
    {
        var trimmed = rawEmail?.Trim().ToLowerInvariant() ?? string.Empty;
        if (string.IsNullOrEmpty(trimmed) || trimmed.Length > 150 || !MailAddress.TryCreate(trimmed, out _))
        {
            throw new DomainException("Email không đúng định dạng.");
        }
        return trimmed;
    }

    private static void ValidatePassword(string? password)
    {
        if (string.IsNullOrEmpty(password) || password.Length < 6)
        {
            throw new DomainException("Mật khẩu tối thiểu 6 ký tự.");
        }
    }

    private static UserRole ParseRole(string? rawRole)
    {
        if (Enum.TryParse<UserRole>(rawRole?.Trim(), ignoreCase: true, out var role))
        {
            return role;
        }
        throw new DomainException("Vai trò không hợp lệ. Chỉ chấp nhận: Member, Trainer, Admin.");
    }

    private static string? NormalizeOptional(string? value, int maxLength)
    {
        var trimmed = value?.Trim();
        if (string.IsNullOrEmpty(trimmed))
        {
            return null;
        }
        return trimmed.Length <= maxLength ? trimmed : trimmed[..maxLength];
    }

    private static string Slugify(string input)
    {
        var normalized = input.Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(normalized.Length);
        foreach (var ch in normalized)
        {
            var cat = CharUnicodeInfo.GetUnicodeCategory(ch);
            if (cat != UnicodeCategory.NonSpacingMark)
            {
                sb.Append(ch == 'đ' || ch == 'Đ' ? 'd' : char.ToLowerInvariant(ch));
            }
        }

        var slug = NonAlphaNumRegex().Replace(sb.ToString(), "-").Trim('-');
        return slug.Length <= 100 ? slug : slug[..100].Trim('-');
    }

    [GeneratedRegex("[^a-z0-9]+")]
    private static partial Regex NonAlphaNumRegex();
}
