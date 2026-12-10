const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { RedisCacheAdapter, RedisRateLimiter, RiotAPI } = require('../dist');
const axios = require('axios');
const exec = promisify(execFile);
const enabled = Boolean(process.env.RIFTJS_REDIS_SERVER && process.env.RIFTJS_REDIS_CLI);
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
let server, directory, command;
before(async () => {
    if (!enabled) return;
    directory = await mkdtemp(join(tmpdir(), 'riftjs-redis-'));
    const socket = join(directory, 'redis.sock');
    server = spawn(process.env.RIFTJS_REDIS_SERVER, ['--port', '0', '--unixsocket', socket, '--save', '', '--appendonly', 'no'], { stdio: ['ignore', 'pipe', 'pipe'] });
    let startupError;
    server.on('error', error => { startupError = error; });
    server.stdout.resume(); server.stderr.resume();
    command = async args => JSON.parse((await exec(process.env.RIFTJS_REDIS_CLI, ['-s', socket, '--json', ...args])).stdout);
    for (let attempt = 0; attempt < 100; attempt++) {
        if (startupError) throw startupError;
        try { assert.equal(await command(['PING']), 'PONG'); return; } catch { await pause(10); }
    }
    throw new Error('Redis did not start');
});
after(async () => {
    if (server && server.exitCode === null) {
        const exited = new Promise(resolve => server.once('exit', resolve));
        server.kill(); await exited;
    }
    if (directory) await rm(directory, { recursive: true, force: true });
});
const redisTest = (name, fn) => test(name, { skip: enabled ? false : 'Set RIFTJS_REDIS_SERVER and RIFTJS_REDIS_CLI to run real Redis integration checks' }, fn);
const request = (key, overrides = {}) => ({ key: key.repeat(64), method: 'GET:match', limits: [{ scope: 'local', limit: 5, intervalMs: 2000 }], ...overrides });

redisTest('Redis reservations are atomic across independent limiter instances', async () => {
    const limiters = Array.from({ length: 30 }, () => new RedisRateLimiter(command));
    const results = await Promise.all(limiters.map(limiter => limiter.acquire(request('a'))));
    assert.equal(results.filter(delay => delay === 0).length, 5);
    assert.ok(results.filter(delay => delay > 0).every(delay => delay <= 2000));
    assert.ok(Number(await command(['PTTL', 'riftjs:rate:' + 'a'.repeat(64)])) > 0);
});

redisTest('Redis learned windows survive rollovers and apply to workers without header history', async () => {
    const limiter = new RedisRateLimiter(command);
    const known = request('b', { limits: [{ scope: 'app', limit: 1, intervalMs: 100, count: 1 }, { scope: 'GET:match', limit: 1, intervalMs: 100, count: 1 }] });
    await limiter.observe(known);
    assert.ok(await limiter.acquire(request('b', { limits: [] })) > 0);
    // Keep the key alive across the short app window with an unrelated long-lived method.
    await limiter.observe(request('b', { method: 'GET:other', limits: [{ scope: 'GET:other', limit: 10, intervalMs: 2000 }] }));
    await pause(120);
    assert.equal(await limiter.acquire(request('b', { limits: [] })), 0);
    assert.ok(await limiter.acquire(request('b', { limits: [] })) > 0);
});

redisTest('Redis method cooldowns spare other methods; application cooldowns block all', async () => {
    const limiter = new RedisRateLimiter(command);
    await limiter.observe({ ...request('c', { limits: [] }), cooldown: { scope: 'GET:match', delayMs: 2000 } });
    assert.ok(await limiter.acquire(request('c', { limits: [] })) > 0);
    assert.equal(await limiter.acquire(request('c', { limits: [], method: 'GET:other' })), 0);
    await limiter.observe({ ...request('c', { limits: [] }), cooldown: { scope: 'app', delayMs: 2000 } });
    assert.ok(await limiter.acquire(request('c', { limits: [], method: 'GET:other' })) > 0);
    assert.equal(await limiter.acquire(request('d', { limits: [] })), 0);
});

redisTest('Redis cache round-trips JSON, expires entries and clears literal namespaces', async () => {
    const cache = new RedisCacheAdapter(command);
    await cache.set('one*:a', { nested: [1, null, 'value'] }, 2000);
    await cache.set('oneX:a', false, 2000);
    await cache.set('two:a', null, 2000);
    assert.deepEqual(await cache.get('one*:a'), { nested: [1, null, 'value'] });
    assert.equal(await cache.get('two:a'), null);
    await cache.clear('one*:');
    assert.equal(await cache.get('one*:a'), undefined);
    assert.equal(await cache.get('oneX:a'), false);
    await cache.set('short', 1, 10.1); await pause(25);
    assert.equal(await cache.get('short'), undefined);
    await assert.rejects(cache.set('invalid', undefined, 10), e => e.code === 'CACHE_ADAPTER_ERROR');
    await command(['SET', 'riftjs:cache:corrupt', 'bad']);
    await assert.rejects(cache.get('corrupt'), e => e.code === 'CACHE_ADAPTER_ERROR');
});

redisTest('independent SDK clients share Redis reservations and cache responses', async () => {
    const adapter = axios.defaults.adapter;
    let count = 0;
    axios.defaults.adapter = async config => { count++; return { config, data: { result: 'shared' }, headers: {}, status: 200, statusText: 'OK' }; };
    try {
        const options = { apiKey: 'redis-integration', loadEnv: false, rateLimits: [{ limit: 1, intervalMs: 2000 }], maxRateLimitWaitMs: 10, distributedRateLimiter: new RedisRateLimiter(command), cache: { adapter: new RedisCacheAdapter(command) } };
        const first = new RiotAPI(options); const second = new RiotAPI(options);
        await first.getMatch('same'); assert.deepEqual(await second.getMatch('same'), { result: 'shared' });
        assert.equal(count, 1);
        await assert.rejects(second.getMatch('different'), e => e.code === 'RATE_LIMIT_WAIT');
        await first.clearCache();
        await assert.rejects(second.getMatch('same'), e => e.code === 'RATE_LIMIT_WAIT');
    } finally { axios.defaults.adapter = adapter; }
});

test('Redis adapters sanitize backend failures and reject invalid prefixes', async () => {
    const broken = async () => { throw new Error('private connection details'); };
    await assert.rejects(new RedisCacheAdapter(broken).get('key'), e => e.code === 'CACHE_ADAPTER_ERROR' && !e.message.includes('private'));
    await assert.rejects(new RedisRateLimiter(broken).acquire(request('f')), e => e.code === 'RATE_LIMIT_ADAPTER_ERROR' && !e.message.includes('private'));
    assert.throws(() => new RedisCacheAdapter(broken, { prefix: '*' }), /prefix/);
});
