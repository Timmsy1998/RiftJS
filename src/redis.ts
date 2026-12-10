import type { CacheAdapter, DistributedRateLimiter, DistributedRateLimitRequest } from './types';
import { RiotAPIError } from './errors';

/** Supply args => client.sendCommand(args), or args => client.call(...args). The caller owns the connection. */
export type RedisCommand = (args: string[]) => Promise<unknown>;
export interface RedisAdapterOptions { prefix?: string }
const prefix = (value: string) => {
    if (!/^[A-Za-z0-9:_-]+$/.test(value)) throw new Error('Invalid Redis prefix');
    return value;
};
const cacheFailure = () => new RiotAPIError('Redis cache adapter failed', { code: 'CACHE_ADAPTER_ERROR' });

/** JSON cache with Redis expiry. clear uses incremental SCAN on a standalone Redis database. */
export class RedisCacheAdapter implements CacheAdapter {
    #prefix: string;
    constructor(private readonly command: RedisCommand, options: RedisAdapterOptions = {}) {
        this.#prefix = prefix(options.prefix ?? 'riftjs:cache:');
    }
    async get(key: string): Promise<unknown> {
        try {
            const value = await this.command(['GET', this.#prefix + key]);
            if (value === null) return undefined;
            if (typeof value !== 'string' && !Buffer.isBuffer(value)) throw cacheFailure();
            const parsed = JSON.parse(String(value));
            if (!parsed || parsed.version !== 1 || !Object.prototype.hasOwnProperty.call(parsed, 'data')) throw cacheFailure();
            return parsed.data;
        } catch { throw cacheFailure(); }
    }
    async set(key: string, value: unknown, ttlMs: number): Promise<void> {
        if (!Number.isFinite(ttlMs) || ttlMs <= 0 || ttlMs > Number.MAX_SAFE_INTEGER) throw new Error('Redis ttlMs must be a positive integer');
        try {
            if (value === undefined) throw cacheFailure();
            await this.command(['SET', this.#prefix + key, JSON.stringify({ version: 1, data: value }), 'PX', String(Math.ceil(ttlMs))]);
        } catch { throw cacheFailure(); }
    }
    async clear(namespace: string): Promise<void> {
        if (!namespace) throw new Error('Redis cache namespace is required');
        const literal = this.#prefix + namespace;
        const pattern = literal.replace(/[\\*?\[\]]/g, '\\$&') + '*';
        try {
            let cursor = '0';
            do {
                const reply = await this.command(['SCAN', cursor, 'MATCH', pattern, 'COUNT', '100']);
                if (!Array.isArray(reply) || reply.length !== 2 || !Array.isArray(reply[1])) throw cacheFailure();
                cursor = String(reply[0]);
                if (!/^\d+$/.test(cursor)) throw cacheFailure();
                for (const key of reply[1]) {
                    if (typeof key !== 'string' || !key.startsWith(literal)) throw cacheFailure();
                    await this.command(['DEL', key]);
                }
            } while (cursor !== '0');
        } catch { throw cacheFailure(); }
    }
}

// One Redis key per credential/host keeps every reservation atomic, including in Redis Cluster.
// Redis TIME supplies a shared clock. Expired windows are pruned and idle state expires.
const rateScript = `
local clock = redis.call('TIME')
local now = tonumber(clock[1]) * 1000 + math.floor(tonumber(clock[2]) / 1000)
local raw = redis.call('GET', KEYS[1])
local state = raw and cjson.decode(raw) or {windows={}, blocked={}}
local input = cjson.decode(ARGV[2])
for _,w in pairs(state.windows) do if w.reset <= now then w.count = 0; w.reset = now + w.duration end end
for scope,reset in pairs(state.blocked) do if reset <= now then state.blocked[scope] = nil end end
for _,w in ipairs(input.limits) do
  local id = w.scope .. ':' .. tostring(w.intervalMs)
  local old = state.windows[id]
  if not old then old = {scope=w.scope, limit=w.limit, duration=w.intervalMs, count=0, reset=now+w.intervalMs}; state.windows[id] = old end
  old.limit = math.min(old.limit, w.limit)
  if ARGV[1] == 'observe' then old.count = math.max(old.count, w.count or 0) end
end
if input.cooldown then
  local scope = input.cooldown.scope
  state.blocked[scope] = math.max(state.blocked[scope] or 0, now + input.cooldown.delayMs)
end
local delay = 0
if ARGV[1] == 'acquire' then
  delay = math.max(0, (state.blocked.app or 0)-now, (state.blocked[input.method] or 0)-now)
  for _,w in pairs(state.windows) do
    if (w.scope == 'local' or w.scope == 'app' or w.scope == input.method) and w.count >= w.limit then delay = math.max(delay, w.reset-now) end
  end
  if delay == 0 then
    for _,w in pairs(state.windows) do if w.scope == 'local' or w.scope == 'app' or w.scope == input.method then w.count = w.count + 1 end end
  end
end
local expires = now + 1
for _,w in pairs(state.windows) do expires = math.max(expires, w.reset) end
for _,reset in pairs(state.blocked) do expires = math.max(expires, reset) end
redis.call('SET', KEYS[1], cjson.encode(state), 'PX', math.ceil(expires-now))
return math.ceil(delay)
`;

/** Shared reservations and learned Riot windows/cooldowns; unavailable Redis fails closed. */
export class RedisRateLimiter implements DistributedRateLimiter {
    #prefix: string;
    constructor(private readonly command: RedisCommand, options: RedisAdapterOptions = {}) {
        this.#prefix = prefix(options.prefix ?? 'riftjs:rate:');
    }
    private async run(action: 'acquire' | 'observe', request: DistributedRateLimitRequest & { cooldown?: { scope: string; delayMs: number } }): Promise<number> {
        if (!/^[a-f0-9]{64}$/.test(request.key) || !request.method || request.limits.some(w => !w.scope || !Number.isSafeInteger(w.limit) || w.limit < 1 || !Number.isSafeInteger(w.intervalMs) || w.intervalMs < 1 || (w.count !== undefined && (!Number.isSafeInteger(w.count) || w.count < 0))) ||
            (request.cooldown && (!request.cooldown.scope || !Number.isSafeInteger(request.cooldown.delayMs) || request.cooldown.delayMs < 0))) throw new Error('Invalid shared rate limit request');
        try {
            const reply = await this.command(['EVAL', rateScript, '1', this.#prefix + request.key, action, JSON.stringify(request)]);
            if (typeof reply !== 'number' || !Number.isSafeInteger(reply) || reply < 0) throw new Error();
            return reply;
        } catch { throw new RiotAPIError('Redis rate limiter failed', { code: 'RATE_LIMIT_ADAPTER_ERROR' }); }
    }
    acquire(request: DistributedRateLimitRequest): Promise<number> { return this.run('acquire', request); }
    async observe(request: DistributedRateLimitRequest & { cooldown?: { scope: string; delayMs: number } }): Promise<void> { await this.run('observe', request); }
}
