using GymHub.Application.Interfaces;
using GymHub.Application.Services;
using GymHub.Infrastructure.Caching;
using Moq;
using StackExchange.Redis;

namespace GymHub.Tests.CheckIns;

public sealed class RedisFactAttribute : FactAttribute
{
    public RedisFactAttribute()
    {
        if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("GYMHUB_TEST_REDIS")))
            Skip = "Set GYMHUB_TEST_REDIS to a Redis 7+ test instance.";
    }
}

public sealed class CheckInServiceTests
{
    [Fact]
    public async Task Issues_random_32_bytes_and_refuses_consumed_token()
    {
        var store = new Mock<IQrTokenStore>();
        var repo = new Mock<ICheckInRepository>(MockBehavior.Strict);
        var service = new CheckInService(store.Object, repo.Object, TimeProvider.System);
        var member = Guid.NewGuid();
        var first = await service.IssueAsync(member);
        Assert.Equal(32, Convert.FromHexString(first.Token).Length);
        Assert.NotEqual(first.Token, (await service.IssueAsync(member)).Token);
        store.Verify(x => x.StoreAsync(first.Token, member, TimeSpan.FromSeconds(60)), Times.Once);
        Assert.Null(await service.ScanAsync(first.Token, default));
    }

    [RedisFact]
    public async Task GetDel_has_one_winner_and_expired_tokens_are_rejected()
    {
        using var redis = await ConnectionMultiplexer.ConnectAsync(Environment.GetEnvironmentVariable("GYMHUB_TEST_REDIS")!);
        var store = new RedisQrTokenStore(redis);
        var token = Guid.NewGuid().ToString("N");
        var member = Guid.NewGuid();
        await store.StoreAsync(token, member, TimeSpan.FromMinutes(1));
        var ttl = await redis.GetDatabase().KeyTimeToLiveAsync("qr:" + token);
        Assert.InRange(ttl!.Value.TotalSeconds, 50, 60);
        var winners = await Task.WhenAll(store.ConsumeAsync(token), store.ConsumeAsync(token));
        Assert.Equal(member, Assert.Single(winners, x => x.HasValue));
        await store.StoreAsync(token, member, TimeSpan.FromMilliseconds(100));
        await Task.Delay(250);
        Assert.Null(await store.ConsumeAsync(token));
    }
}
