using GymHub.Application.DTOs.Memberships;
using GymHub.Application.Interfaces;
using GymHub.Domain.Enums;
using GymHub.Domain.Exceptions;
using GymHub.Domain.Factories;
using GymHub.Domain.Pricing;

namespace GymHub.Application.Services;

public interface IMembershipService
{
    Task<IReadOnlyList<MembershipPlanDto>> GetPlansAsync(CancellationToken ct = default);
    Task<MembershipPlanDto> CreatePlanAsync(CreateMembershipPlanRequest request, CancellationToken ct = default);
    Task<MembershipDto> PurchaseAsync(Guid memberId, PurchaseMembershipRequest request, CancellationToken ct = default);
    Task<IReadOnlyList<MembershipDto>> GetMemberMembershipsAsync(Guid memberId, CancellationToken ct = default);
    Task<IReadOnlyList<MembershipDto>> GetAdminMembershipsAsync(string? statusFilter = null, CancellationToken ct = default);
    Task<MembershipDto> ConfirmPaymentAsync(Guid membershipId, CancellationToken ct = default);
}

public sealed class MembershipService(
    IMembershipPlanRepository planRepository,
    IMembershipRepository membershipRepository,
    IMemberRepository memberRepository,
    IUnitOfWork unitOfWork,
    TimeProvider? timeProvider = null) : IMembershipService
{
    private static readonly TimeSpan VietnamOffset = TimeSpan.FromHours(7);
    private readonly TimeProvider _clock = timeProvider ?? TimeProvider.System;

    public async Task<IReadOnlyList<MembershipPlanDto>> GetPlansAsync(CancellationToken ct = default)
    {
        var plans = await planRepository.GetAllAsync(ct);
        return plans.Select(MembershipPlanDto.FromEntity).ToList();
    }

    public async Task<MembershipPlanDto> CreatePlanAsync(
        CreateMembershipPlanRequest request,
        CancellationToken ct = default)
    {
        var plan = MembershipFactory.CreatePlan(
            request.Name,
            request.DurationDays,
            request.Price,
            request.Description);

        if (await planRepository.ExistsByNameAsync(plan.Name, ct))
        {
            throw new ConflictException($"Loại gói tập '{plan.Name}' đã tồn tại.");
        }

        await planRepository.AddAsync(plan, ct);
        await unitOfWork.SaveChangesAsync(ct);

        return MembershipPlanDto.FromEntity(plan);
    }

    public async Task<MembershipDto> PurchaseAsync(
        Guid memberId,
        PurchaseMembershipRequest request,
        CancellationToken ct = default)
    {
        if (request.PlanId == Guid.Empty)
        {
            throw new DomainException("Vui lòng chọn loại gói tập hợp lệ.");
        }

        var member = await memberRepository.GetByIdAsync(memberId, ct)
            ?? throw new UnauthorizedDomainException("Không tìm thấy thông tin hội viên.");

        var plan = await planRepository.GetByIdAsync(request.PlanId, ct)
            ?? throw new NotFoundDomainException("Không tìm thấy loại gói tập đã chọn.");

        var pricingStrategy = PricingStrategyResolver.Resolve(request.PromoCode);
        var now = _clock.GetUtcNow();
        var today = ToVietnamDate(now);

        var membership = MembershipFactory.Create(member.Id, plan, today, pricingStrategy, now);

        await membershipRepository.AddAsync(membership, ct);
        await unitOfWork.SaveChangesAsync(ct);

        return MembershipDto.FromDetails(new MembershipWithDetails(membership, plan, member), today);
    }

    public async Task<IReadOnlyList<MembershipDto>> GetMemberMembershipsAsync(
        Guid memberId,
        CancellationToken ct = default)
    {
        var today = ToVietnamDate(_clock.GetUtcNow());
        var records = await membershipRepository.GetByMemberIdAsync(memberId, ct);
        return records.Select(r => MembershipDto.FromDetails(r, today)).ToList();
    }

    public async Task<IReadOnlyList<MembershipDto>> GetAdminMembershipsAsync(
        string? statusFilter = null,
        CancellationToken ct = default)
    {
        MembershipStatus? parsedStatus = null;
        if (!string.IsNullOrWhiteSpace(statusFilter))
        {
            if (!Enum.TryParse<MembershipStatus>(statusFilter.Trim(), ignoreCase: true, out var status))
            {
                throw new DomainException($"Bộ lọc trạng thái gói '{statusFilter}' không hợp lệ.");
            }

            parsedStatus = status;
        }

        var today = ToVietnamDate(_clock.GetUtcNow());
        var records = await membershipRepository.GetAllWithDetailsAsync(parsedStatus, ct);
        return records.Select(r => MembershipDto.FromDetails(r, today)).ToList();
    }

    public async Task<MembershipDto> ConfirmPaymentAsync(
        Guid membershipId,
        CancellationToken ct = default)
    {
        if (membershipId == Guid.Empty)
        {
            throw new DomainException("Mã hợp đồng gói tập không hợp lệ.");
        }

        var details = await membershipRepository.GetWithDetailsByIdAsync(membershipId, ct)
            ?? throw new NotFoundDomainException("Không tìm thấy hợp đồng gói tập cần xác nhận.");

        var today = ToVietnamDate(_clock.GetUtcNow());
        details.Membership.Activate(today, details.Plan.DurationDays);

        await unitOfWork.SaveChangesAsync(ct);

        return MembershipDto.FromDetails(details, today);
    }

    private static DateOnly ToVietnamDate(DateTimeOffset timestamp) =>
        DateOnly.FromDateTime(timestamp.ToOffset(VietnamOffset).DateTime);
}
