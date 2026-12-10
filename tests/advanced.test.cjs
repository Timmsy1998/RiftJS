const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const { RiotAPI, DataDragon, MemoryCacheAdapter, validateResponse, ResponseValidationError, RIOT_ENDPOINTS, importMatches } = require('../dist');
const { createMockRiotAPI, createMatchFixture, createAccountFixture, createSummonerFixture } = require('@timmsy/riftjs/testing');
const original = axios.defaults.adapter;
let requests, handler;
const api = options => new RiotAPI({ apiKey: 'secret', loadEnv: false, rateLimits: [], ...options });
beforeEach(() => {
    requests = [];
    handler = () => createMatchFixture();
    axios.defaults.adapter = async config => { requests.push(config); return { config, data: await handler(config), headers: {}, status: 200, statusText: 'OK' }; };
});
afterEach(() => { axios.defaults.adapter = original; });

test('shared adapters isolate credentials/namespaces and clone cached responses', async () => {
    const store = new MemoryCacheAdapter();
    const keys = [];
    const adapter = { get: async key => { keys.push(key); return store.get(key); }, set: async (...args) => store.set(...args), clear: async ns => store.clear(ns) };
    const first = api({ cache: { adapter } });
    const second = api({ cache: { adapter } });
    (await first.getMatch('private-match')).metadata.matchId = 'mutated';
    assert.equal((await second.getMatch('private-match')).metadata.matchId, 'EUW1_1');
    assert.equal(requests.length, 1);
    await api({ apiKey: 'other', cache: { adapter } }).getMatch('private-match');
    await api({ cache: { adapter, namespace: 'other' } }).getMatch('private-match');
    assert.equal(requests.length, 3);
    assert.ok(keys.every(key => /^[a-f0-9]{64}:[a-f0-9]{64}$/.test(key)));
    await first.clearCache();
    await second.getMatch('private-match');
    assert.equal(requests.length, 4);
    await second.getMatch('private-match', { cache: false });
    assert.equal(requests.length, 5);
});

test('memory cache enforces LRU, TTL, cloning and scoped clearing', async () => {
    const cache = new MemoryCacheAdapter(2);
    cache.set('a:1', { value: 1 }, 1000); cache.set('b:1', null, 1000);
    cache.get('a:1').value = 2;
    cache.set('a:2', 2, 1000);
    assert.equal(cache.get('b:1'), undefined);
    assert.deepEqual(cache.get('a:1'), { value: 1 });
    cache.clear('a:'); assert.equal(cache.get('a:2'), undefined);
    cache.set('expiring', null, 1);
    await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(cache.get('expiring'), undefined);
});

test('cache adapter failures are sanitized', async () => {
    const broken = api({ cache: { adapter: { get() { throw new Error('secret'); }, set() {}, clear() { return Promise.reject(new Error('secret')); } } } });
    await assert.rejects(broken.getMatch('id'), error => error.code === 'CACHE_ADAPTER_ERROR' && !error.message.includes('secret'));
    await assert.rejects(broken.clearCache(), error => error.code === 'CACHE_ADAPTER_ERROR');
});

test('validators cover every catalog response and reject nested mismatches without values', () => {
    const schemas = require('../src/response-schemas.json');
    for (const endpoint of RIOT_ENDPOINTS) assert.ok(schemas.endpoints[endpoint.id]);
    validateResponse('match-v5.getMatch', createMatchFixture());
    validateResponse('account-v1.getByPuuid', createAccountFixture());
    validateResponse('summoner-v4.getByPUUID', createSummonerFixture());
    assert.throws(() => validateResponse('match-v5.getMatch', createMatchFixture({ info: { gameDuration: 'PRIVATE' } })), error => {
        assert.ok(error instanceof ResponseValidationError);
        assert.ok(error.issues.some(issue => issue.path === '$.info.gameDuration'));
        assert.ok(!JSON.stringify(error).includes('PRIVATE'));
        return true;
    });
    validateResponse('match-v5.getMatch', { ...createMatchFixture(), futureField: true });
});

test('validation is opt-in and invalid network responses never enter the cache', async () => {
    handler = () => ({ unexpected: true });
    assert.deepEqual(await api().getMatch('id'), { unexpected: true });
    const checked = api({ cache: true, validateResponses: true });
    await assert.rejects(checked.getMatch('id'), ResponseValidationError);
    handler = () => createMatchFixture();
    await checked.getMatch('id'); await checked.getMatch('id');
    assert.equal(requests.length, 3);
    handler = () => ({ invalid: true });
    await assert.rejects(checked.getMatchById('different'), ResponseValidationError);
});

function importer(ids = ['a', 'b', 'c']) {
    return createMockRiotAPI({
        'match-v5.getMatchIdsByPUUID': request => ids.slice(request.query.start, request.query.start + request.query.count),
        'match-v5.getMatch': request => createMatchFixture({ metadata: { matchId: request.params.matchId } }),
    }, { validateResponses: true });
}

test('imports resume pending details without fetching the page again and pin the time window', async () => {
    const mock = importer(); let saved;
    const stored = [];
    const options = { pageSize: 3, maxMatches: 1, onMatch: (_match, id) => stored.push(id), onCheckpoint: cp => { saved = JSON.parse(JSON.stringify(cp)); } };
    const checkpoint = await mock.importMatches('player', options);
    assert.deepEqual(checkpoint.pendingIds, ['b', 'c']);
    assert.equal(checkpoint.nextStart, 3);
    mock.resetCalls();
    const resumed = await mock.importMatches('player', { ...options, maxMatches: 10, checkpoint: saved, concurrency: 2 });
    assert.deepEqual(stored.sort(), ['a', 'b', 'c']);
    assert.equal(resumed.imported, 3); assert.equal(resumed.done, true);
    const page = mock.calls.find(call => call.endpoint === 'match-v5.getMatchIdsByPUUID');
    assert.equal(page.query.start, 3); assert.equal(page.query.endTime, checkpoint.query.endTime);
    assert.equal(mock.calls[0].endpoint, 'match-v5.getMatch');
    await assert.rejects(mock.importMatches('other', { ...options, checkpoint }), /Checkpoint/);
});

test('failed acknowledgement leaves the match pending and quiesces all workers before rejecting', async () => {
    const mock = importer(); let checkpoint; let callbacks = 0;
    await assert.rejects(mock.importMatches('player', {
        concurrency: 3, pageSize: 3,
        onCheckpoint: cp => { checkpoint = cp; },
        onMatch: async () => { callbacks++; throw new Error('storage failed'); },
    }), /storage failed/);
    assert.equal(callbacks, 1); assert.deepEqual(checkpoint.pendingIds, ['a', 'b', 'c']);
    const result = await mock.importMatches('player', { checkpoint, onMatch() {} });
    assert.equal(result.imported, 3); assert.equal(result.done, true);
});

test('checkpoint failure replays a persisted match and no details run before page checkpoint storage', async () => {
    const mock = importer(['a']); let persisted = 0; let checkpoint;
    await assert.rejects(mock.importMatches('player', {
        onMatch() { persisted++; },
        onCheckpoint(cp) { if (cp.imported) throw new Error('disk failed'); checkpoint = cp; },
    }), /disk failed/);
    await mock.importMatches('player', { checkpoint, onMatch() { persisted++; } });
    assert.equal(persisted, 2);
    mock.resetCalls();
    await assert.rejects(mock.importMatches('player', { onMatch() {}, onCheckpoint(cp) { if (cp.pendingIds.length) throw new Error('page failed'); } }), /page failed/);
    assert.equal(mock.calls.length, 1);
});

test('mock handlers are offline, typed by endpoint, record detached calls and honor cancellation', async () => {
    axios.defaults.adapter = () => { throw new Error('network forbidden'); };
    const mock = createMockRiotAPI({ 'account-v1.getByRiotId': createAccountFixture() });
    await mock.getAccountByRiotId('Name#TAG');
    assert.deepEqual(mock.calls[0].params, { gameName: 'Name', tagLine: 'TAG' });
    mock.calls[0].params.gameName = 'changed';
    assert.equal(mock.calls[0].params.gameName, 'Name');
    await assert.rejects(mock.getMatch('id'), /No mock handler/);
    mock.setHandler('match-v5.getMatch', () => new Promise(() => {}));
    const controller = new AbortController();
    const pending = mock.getMatch('id', { signal: controller.signal });
    controller.abort();
    await assert.rejects(pending, error => error.code === 'ERR_CANCELED');
    const esm = await import('@timmsy/riftjs/testing');
    assert.equal(esm.createMockRiotAPI, createMockRiotAPI);
});

test('Data Dragon supports caching, bypass, timeout, validation and diagnostics without credentials', async () => {
    handler = () => ['16.24.1']; const events = [];
    const dd = new DataDragon('16.24.1', 'en_US', { cache: true, timeoutMs: 1234, validateResponses: true, onEvent: event => events.push(event) });
    await dd.getVersions(); await dd.getVersions();
    assert.equal(requests.length, 1); assert.equal(requests[0].timeout, 1234);
    assert.equal(requests[0].headers.get('X-Riot-Token'), undefined);
    assert.ok(events.some(event => event.type === 'cache:hit'));
    await dd.getVersions({ cache: false }); await dd.clearCache(); await dd.getVersions();
    assert.equal(requests.length, 3);
    handler = () => [123];
    await assert.rejects(dd.getLanguages(), ResponseValidationError);
});

test('Data Dragon discovery keeps another subscriber running when one cancels', async () => {
    let release;
    handler = config => config.url.includes('versions') ? new Promise(resolve => { release = () => resolve(['16.24.1']); }) : { data: {} };
    const dd = new DataDragon(); const controller = new AbortController();
    const first = dd.getChampions({ signal: controller.signal });
    const second = dd.getChampions();
    while (!release) await new Promise(resolve => setImmediate(resolve));
    controller.abort(); release();
    await assert.rejects(first, error => error.code === 'ERR_CANCELED');
    await second;
    assert.equal(requests.filter(config => config.url.includes('versions')).length, 1);
});

test('canceling a slow cache read does not wait for the adapter', async () => {
    const controller = new AbortController();
    const checked = api({ cache: { adapter: { get: () => new Promise(() => {}), set() {}, clear() {} } } });
    const pending = checked.getMatch('id', { signal: controller.signal });
    controller.abort();
    await assert.rejects(pending, error => error.code === 'ERR_CANCELED');
    assert.equal(requests.length, 0);
});

test('validation accepts empty mutation bodies and rejects unexpected values', async () => {
    handler = () => '';
    await api({ validateResponses: true }).updateTournamentCode('code', { allowedParticipants: ['p'] });
    handler = () => ({ unexpected: true });
    await assert.rejects(api({ validateResponses: true }).updateTournamentCode('code', { allowedParticipants: ['p'] }), ResponseValidationError);
});

test('imports support cancellation, empty pages, zero limits and reject corrupt checkpoints', async () => {
    const mock = importer([]); const signal = AbortSignal.abort();
    await assert.rejects(mock.importMatches('player', { signal, onMatch() {} }), error => error.code === 'ERR_CANCELED');
    assert.equal(mock.calls.length, 0);
    const zero = await mock.importMatches('player', { maxMatches: 0, onMatch() {} });
    assert.equal(mock.calls.length, 0); assert.equal(zero.done, false);
    const done = await mock.importMatches('player', { onMatch() { assert.fail('empty history'); } });
    assert.equal(done.done, true);
    assert.deepEqual(await importMatches(mock, 'player', { checkpoint: done, onMatch() {} }), done);
    await assert.rejects(mock.importMatches('player', { checkpoint: { ...done, query: { ...done.query, start: 123 } }, onMatch() {} }), /Checkpoint/);
});

test('shared cache contents are validated before being returned to an opted-in client', async () => {
    const adapter = new MemoryCacheAdapter(); handler = () => ({ bad: true });
    await api({ cache: { adapter } }).getMatch('id');
    await assert.rejects(api({ cache: { adapter }, validateResponses: true }).getMatch('id'), ResponseValidationError);
    assert.equal(requests.length, 1);
});
