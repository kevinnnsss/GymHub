using GymHub.Domain.Entities;
using GymHub.Domain.Exceptions;

namespace GymHub.Domain.Pricing;

public interface IPricingStrategy
{
    string PolicyCode { get; }
    decimal CalculatePrice(MembershipPlan plan);
}

public sealed class StandardPricingStrategy : IPricingStrategy
{
    public string PolicyCode => "STANDARD";

    public decimal CalculatePrice(MembershipPlan plan)
    {
        ArgumentNullException.ThrowIfNull(plan);
        if (plan.Price < 0)
        {
            throw new DomainException("Giá gói tập không được âm.");
        }

        return Math.Round(plan.Price, 0, MidpointRounding.AwayFromZero);
    }
}

public sealed class StudentPricingStrategy : IPricingStrategy
{
    public const decimal DiscountRate = 0.20m;

    public string PolicyCode => PricingStrategyResolver.StudentPromoCode;

    public decimal CalculatePrice(MembershipPlan plan)
    {
        ArgumentNullException.ThrowIfNull(plan);
        if (plan.Price < 0)
        {
            throw new DomainException("Giá gói tập không được âm.");
        }

        var discounted = plan.Price * (1m - DiscountRate);
        return Math.Round(discounted, 0, MidpointRounding.AwayFromZero);
    }
}

public static class PricingStrategyResolver
{
    public const string StudentPromoCode = "SINHVIEN";

    public static IPricingStrategy Resolve(string? promoCode)
    {
        var normalized = promoCode?.Trim().ToUpperInvariant();
        if (string.IsNullOrEmpty(normalized))
        {
            return new StandardPricingStrategy();
        }

        return normalized switch
        {
            StudentPromoCode => new StudentPricingStrategy(),
            _ => throw new DomainException(
                $"Mã ưu đãi '{promoCode?.Trim()}' không hợp lệ. Mã hỗ trợ hiện tại: {StudentPromoCode} (giảm 20%).")
        };
    }
}
