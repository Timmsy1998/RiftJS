const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const { RiotAPI, DataDragon, resolveDataDragonVersion } = require('../dist');
const { createMockRiotAPI, createMatchFixture } = require('../dist/testing');
const original = axios.defaults.adapter;
const tick = () => new Promise(resolve => setImmediate(resolve));
const api = options => new RiotAPI({ apiKey: 'secret', loadEnv: false, rateLimits: [], ...options });
let requests, handler;
beforeEach(() => {
    requests = [];
    handler = () => createMatchFixture();
    axios.defaults.adapter = async config => { requests.push(config); return { config, data: await handler(config), headers: {}, status: 200, statusText: 'OK' }; };
});
afterEach(() => { axios.defaults.adapter = original; });

test('priorities reorder only queued requests; equal priorities preserve FIFO', async () => {
    let release;
    handler = config => config.url.endsWith('/active') ? new Promise(resolve => { release = resolve; }) : {};
    const client = api();
    const active = client.getMatch('active'); await tick();
    const queued = [['low', -1], ['high1', 5], ['normal', 0], ['high2', 5]].map(([id, priority]) => client.getMatch(id, { priority }));
    await tick();
    assert.equal(requests.length, 1);
    release({}); await Promise.all([active, ...queued]);
    assert.deepEqual(requests.map(r => r.url.split('/').pop()), ['active', 'high1', 'high2', 'normal', 'low']);
});

test('queue bounds exclude active work, apply per host and reclaim canceled slots', async () => {
    let release;
    handler = config => config.url.endsWith('/active') ? new Promise(resolve => { release = resolve; }) : {};
    const client = api({ maxQueueSize: 1 });
    const active = client.getMatch('active'); await tick();
    const controller = new AbortController();
    const canceled = client.getMatch('canceled', { signal: controller.signal });
    const rejection = assert.rejects(canceled, e => e.code === 'ERR_CANCELED');
    await assert.rejects(client.getMatch('full'), e => e.code === 'QUEUE_FULL');
    await client.getMatch('other-host', { region: 'AMERICAS' });
    controller.abort(); await rejection;
    const queued = client.getMatch('replacement'); await tick();
    release({}); await Promise.all([active, queued]);
    assert.ok(!requests.some(r => /canceled|full/.test(r.url)));
    assert.throws(() => api({ maxQueueSize: -1 }), /maxQueueSize/);
    await assert.rejects(client.getMatch('invalid', { priority: 0.5 }), /priority/);
});

test('deduplicated subscribers share one queue slot and one shared reservation', async () => {
    let release;
    handler = () => new Promise(resolve => { release = resolve; });
    let reserved = 0;
    const limiter = { acquire: async () => { reserved++; return 0; }, observe: async () => {} };
    const client = api({ maxQueueSize: 0, deduplicate: true, distributedRateLimiter: limiter });
    const first = client.getMatch('same'); await tick();
    const second = client.getMatch('same', { priority: 100 });
    await assert.rejects(client.getMatch('other'), e => e.code === 'QUEUE_FULL');
    release({}); await Promise.all([first, second]);
    assert.equal(reserved, 1);
});

test('shared identities isolate credentials and hosts, independently of cache namespaces and unused tokens', async () => {
    const captured = [];
    const limiter = { acquire: async request => { captured.push(request); return 0; }, observe: async () => {} };
    await api({ distributedRateLimiter: limiter }).getMatch('one');
    await api({ distributedRateLimiter: limiter, cache: { namespace: 'different' }, accessToken: 'unused' }).getMatch('two');
    await api({ distributedRateLimiter: limiter, apiKey: 'different' }).getMatch('three');
    await api({ distributedRateLimiter: limiter }).getMatch('four', { region: 'AMERICAS' });
    assert.equal(captured[0].key, captured[1].key);
    assert.notEqual(captured[0].key, captured[2].key);
    assert.notEqual(captured[0].key, captured[3].key);
    assert.match(captured[0].key, /^[a-f0-9]{64}$/);
    assert.equal(captured[0].method, 'GET:/lol/match/v5/matches/{matchId}');
    assert.ok(!JSON.stringify(captured).includes('secret'));
});

test('shared delays respect wait bounds, fail closed and permit prompt cancellation', async () => {
    const options = { distributedRateLimiter: { acquire: async () => 1000, observe: async () => {} }, maxRateLimitWaitMs: 1 };
    await assert.rejects(api(options).getMatch('wait'), e => e.code === 'RATE_LIMIT_WAIT');
    options.distributedRateLimiter.acquire = async () => { throw new Error('secret'); };
    await assert.rejects(api(options).getMatch('error'), e => e.code === 'RATE_LIMIT_ADAPTER_ERROR' && !e.message.includes('secret'));
    options.distributedRateLimiter.acquire = () => new Promise(() => {});
    const controller = new AbortController();
    const pending = api(options).getMatch('cancel', { signal: controller.signal });
    const rejection = assert.rejects(pending, e => e.code === 'ERR_CANCELED');
    await tick(); controller.abort(); await rejection;
    assert.equal(requests.length, 0);
});

test('shared observers receive learned app/method windows and exhausted 429 cooldowns', async () => {
    const observed = [];
    const limiter = { acquire: async () => 0, observe: async request => { observed.push(request); } };
    axios.defaults.adapter = async config => { throw new axios.AxiosError('limited', 'ERR_BAD_REQUEST', config, {}, { config, status: 429, headers: { 'retry-after': '0.0005', 'x-rate-limit-type': 'method', 'x-app-rate-limit': '20:1', 'x-app-rate-limit-count': '15:1', 'x-method-rate-limit': '5:1', 'x-method-rate-limit-count': '5:1' } }); };
    await assert.rejects(api({ distributedRateLimiter: limiter, maxRetries: 0 }).getMatch('limited'), e => e.status === 429);
    assert.equal(observed.length, 1);
    assert.deepEqual(observed[0].cooldown, { scope: observed[0].method, delayMs: 1 });
    assert.ok(observed[0].limits.some(w => w.scope === 'app' && w.count === 15));
    assert.ok(observed[0].limits.some(w => w.scope === observed[0].method && w.count === 5));
});

test('cached results bypass shared reservations', async () => {
    let reserved = 0;
    const client = api({ cache: true, distributedRateLimiter: { acquire: async () => { reserved++; return 0; }, observe: async () => {} } });
    await client.getMatch('same'); await client.getMatch('same');
    assert.equal(reserved, 1);
});

test('patch resolution compares numeric builds and rejects unavailable or malformed patches', () => {
    assert.equal(resolveDataDragonVersion('16.24.123.456', ['16.25.1', '16.24.2', '16.24.10', 'bad']), '16.24.10');
    assert.throws(() => resolveDataDragonVersion('16.23.1', ['16.24.1']), /No Data Dragon/);
    assert.throws(() => resolveDataDragonVersion('16.24/bad', []), /Invalid game/);
});

test('match-pinned Data Dragon clients preserve locale, caching and request controls', async () => {
    handler = config => config.url.endsWith('versions.json') ? ['16.24.2', '16.24.10', '16.25.1'] : { data: {} };
    const client = new DataDragon('16.25.1', 'fr_FR', { cache: true, timeoutMs: 1234 });
    const pinned = await client.forMatch({ info: { gameVersion: '16.24.123.456' } }, { priority: 4 });
    assert.equal(client.version, '16.25.1'); assert.equal(pinned.version, '16.24.10');
    assert.equal(requests[0].priority, 4);
    await pinned.getChampions(); await pinned.getChampions();
    assert.equal(requests.length, 2);
    assert.match(requests[1].url, /16\.24\.10\/data\/fr_FR/);
    assert.equal(requests[1].timeout, 1234);
});

test('import progress distinguishes fetched, acknowledged and resumed totals; observer failures are isolated', async () => {
    const events = [];
    const client = createMockRiotAPI({ 'match-v5.getMatchIdsByPUUID': () => ['one', 'two'], 'match-v5.getMatch': () => createMatchFixture() });
    const first = await client.importMatches('player', { maxMatches: 1, onMatch() {}, onProgress(event) { events.push(event); return Promise.reject(new Error('observer')); } });
    assert.deepEqual(events.map(e => e.phase), ['started', 'page', 'fetched', 'saved', 'completed']);
    assert.equal(events.at(-1).saved, 1); assert.equal(events.at(-1).pending, 1);
    assert.equal(events.at(-1).done, false); assert.ok(Object.isFrozen(events[0]));
    events.length = 0;
    await client.importMatches('player', { checkpoint: first, onMatch() {}, onProgress: event => { events.push(event); } });
    assert.equal(events.at(-1).fetched, 1); assert.equal(events.at(-1).saved, 1);
    assert.equal(events.at(-1).totalSaved, 2); assert.equal(events.at(-1).done, true);
    assert.ok(events.every(e => e.elapsedMs >= 0));
});

test('failed persistence reports error without acknowledging the fetched match', async () => {
    const events = [];
    const client = createMockRiotAPI({ 'match-v5.getMatchIdsByPUUID': () => ['one'], 'match-v5.getMatch': () => createMatchFixture() });
    await assert.rejects(client.importMatches('player', { onMatch() { throw new Error('storage'); }, onProgress: e => { events.push(e); } }), /storage/);
    assert.equal(events.at(-1).phase, 'error'); assert.equal(events.at(-1).saved, 0);
    assert.equal(events.at(-1).fetched, 1); assert.equal(events.at(-1).pending, 1);
});
