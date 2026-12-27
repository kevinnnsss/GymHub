using GymHub.Application.Interfaces;
using StackExchange.Redis;

namespace GymHub.Infrastructure.Caching;

public sealed class RedisQrTokenStore(IConnectionMultiplexer redis) : IQrTokenStore
{
    public async Task StoreAsync(string token, Guid member, TimeSpan ttl) =>
        await redis.GetDatabase().StringSetAsync("qr:" + token, member.ToString(), ttl);

    public async Task<Guid?> ConsumeAsync(string token)
    {
        var value = await redis.GetDatabase().StringGetDeleteAsync("qr:" + token);
        return Guid.TryParse(value.ToString(), out var member) ? member : null;
    }
}
