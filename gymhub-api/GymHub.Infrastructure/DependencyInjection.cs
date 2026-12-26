using GymHub.Application.Interfaces;
using GymHub.Application.Services;
using GymHub.Infrastructure.Persistence;
using GymHub.Infrastructure.Persistence.Repositories;
using GymHub.Infrastructure.Security;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace GymHub.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("Default")
            ?? Environment.GetEnvironmentVariable("GYMHUB_DB")
            ?? throw new InvalidOperationException("Chưa cấu hình chuỗi kết nối ConnectionStrings:Default.");

        services.AddDbContext<GymHubDbContext>(options =>
            GymHubDbContextConfiguration.ConfigureNpgsql(options, connectionString));

        services.AddScoped<IUnitOfWork>(sp => sp.GetRequiredService<GymHubDbContext>());
        services.AddScoped<IMemberRepository, MemberRepository>();
        services.AddScoped<IRefreshTokenRepository, RefreshTokenRepository>();
        services.AddScoped<IMembershipPlanRepository, MembershipPlanRepository>();
        services.AddScoped<IMembershipRepository, MembershipRepository>();
        services.AddScoped<IClassTypeRepository, ClassTypeRepository>();
        services.AddScoped<ITrainerRepository, TrainerRepository>();
        services.AddScoped<IClassSessionRepository, ClassSessionRepository>();

        services.Configure<JwtOptions>(configuration.GetSection(JwtOptions.SectionName));
        services.AddSingleton(TimeProvider.System);
        services.AddSingleton<IPasswordHasher, Argon2PasswordHasher>();
        services.AddSingleton<IJwtTokenGenerator, JwtTokenGenerator>();

        services.AddScoped<IAuthService, AuthService>();
        services.AddScoped<BookingService>();
        services.AddScoped<SessionQueries>();
        services.AddScoped<IMembershipService, MembershipService>();
        services.AddScoped<ICatalogService, CatalogService>();

        return services;
    }
}
