using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace GymHub.Infrastructure.Persistence;

public sealed class GymHubDesignTimeDbContextFactory : IDesignTimeDbContextFactory<GymHubDbContext>
{
    public GymHubDbContext CreateDbContext(string[] args)
    {
        var connection = Environment.GetEnvironmentVariable("GYMHUB_DB")
            ?? "Host=localhost;Port=5432;Database=gymhub;Username=postgres;Password=postgres";

        var options = new DbContextOptionsBuilder<GymHubDbContext>();
        GymHubDbContextConfiguration.ConfigureNpgsql(options, connection);
        return new GymHubDbContext(options.Options);
    }
}
