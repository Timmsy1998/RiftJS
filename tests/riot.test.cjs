const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const { RiotAPI, RiotAPIError, RIOT_ENDPOINTS, DataDragon } = require('../dist');
const originalAdapter = axios.defaults.adapter;
let requests;
let handler;
const response = (config, data = {}, headers = {}) => ({ config, data, headers, status: 200, statusText: 'OK' });
const fail = (config, status, headers = {}) => {
    throw new axios.AxiosError('SECRET in upstream error', 'ERR_BAD_RESPONSE', config, {}, { ...response(config, { status: { message: 'SECRET' } }, headers), status });
};
const client = options => new RiotAPI({ apiKey: 'SECRET', accessToken: 'OAUTH_SECRET', rateLimits: [], ...options });
beforeEach(() => {
    requests = [];
    handler = config => response(config);
    axios.defaults.adapter = async config => { requests.push(config); return handler(config); };
});
afterEach(() => { axios.defaults.adapter = originalAdapter; });
const codeBody = { teamSize: 5, mapType: 'SUMMONERS_RIFT', pickType: 'TOURNAMENT_DRAFT', spectatorType: 'ALL', allowedParticipants: ['puuid'] };

test('every published operation has a working named wrapper with correct HTTP method, route, encoded path and body', async () => {
    const api = client({ region: 'EUW1' });
    assert.equal(RIOT_ENDPOINTS.length, 53);
    assert.equal(new Set(RIOT_ENDPOINTS.map(e => e.id)).size, RIOT_ENDPOINTS.length);
    for (const endpoint of RIOT_ENDPOINTS) {
        const keys = [...endpoint.path.matchAll(/\{([^}]+)\}/g)].map(m => m[1]);
        const args = keys.map(k => ['championId','challengeId','tournamentId'].includes(k) ? 42 : 'a/b #?');
        let body;
        if (endpoint.method !== 'GET') {
            body = endpoint.id.endsWith('.registerProviderData') ? { region: 'EUW', url: 'https://example.com/callback' } : endpoint.id.endsWith('.registerTournament') ? { providerId: 42 } : codeBody;
            args.push(body);
            if (endpoint.id.endsWith('.createTournamentCode')) args.push(42, 2);
        }
        args.push({ query: { page: 2 } });
        await api[endpoint.name](...args);
        const request = requests.at(-1);
        assert.equal(request.method.toUpperCase(), endpoint.method, endpoint.id);
        assert.equal(request.url, endpoint.path.replace(/\{([^}]+)\}/g, (_, k) => encodeURIComponent(String(args[keys.indexOf(k)]))), endpoint.id);
        assert.equal(request.baseURL, endpoint.route === 'tournament' ? 'https://americas.api.riotgames.com' : endpoint.route === 'platform' ? 'https://euw1.api.riotgames.com' : 'https://europe.api.riotgames.com');
        assert.equal(request.headers.toJSON().Authorization, endpoint.rso ? 'Bearer OAUTH_SECRET' : undefined);
        assert.equal(request.headers.toJSON()['X-Riot-Token'], endpoint.rso ? undefined : 'SECRET');
        if (body) assert.deepEqual(JSON.parse(request.data), body);
        assert.equal(request.maxRedirects, 0);
        assert.equal(request.timeout, 10000);
    }
});

test('platform/regional/account/tournament routes remain separate, including SEA account routing', async () => {
    const api = client({ region: 'SG2' });
    await api.getAccountByRiotId('Name#Tag');
    await api.getAccountByPuuid('puuid');
    await api.getMatchById('SG2_123');
    await api.getSummonerByPuuid('puuid');
    await api.getMatch('NA1_123', { region: 'AMERICAS' });
    await api.registerTournamentStub({ providerId: 1 });
    assert.deepEqual(requests.map(r => r.baseURL), ['https://asia.api.riotgames.com','https://asia.api.riotgames.com','https://sea.api.riotgames.com','https://sg2.api.riotgames.com','https://americas.api.riotgames.com','https://americas.api.riotgames.com']);
    await assert.rejects(api.getPlatformStatus({ region: 'AMERICAS' }), /platform/);
    await assert.rejects(api.getMatch('id', { region: 'evil.example' }), /routing/);
});

test('replays use the token player and reject the removed PUUID endpoint', async () => {
    const replay = { total: 1, matchFileURLs: ['https://example.com/replay'] };
    handler = config => response(config, replay);
    const api = new RiotAPI({ accessToken: 'OAUTH_SECRET', region: 'ME1', rateLimits: [] });
    assert.deepEqual(await api.getMatchReplays(), replay);
    assert.deepEqual(await api.callEndpoint('match-v5.getReplayByAccessToken', {}, { region: 'ASIA' }), replay);
    assert.deepEqual(requests.map(r => r.baseURL), ['https://europe.api.riotgames.com', 'https://asia.api.riotgames.com']);
    for (const request of requests) {
        assert.equal(request.url, '/lol/match/v5/matches/replays');
        assert.deepEqual(Object.keys(request.params ?? {}), []);
        assert.equal(request.headers.toJSON().Authorization, 'Bearer OAUTH_SECRET');
        assert.equal(request.headers.toJSON()['X-Riot-Token'], undefined);
    }
    await assert.rejects(client({ accessToken: undefined }).getMatchReplays(), /accessToken/);
    await assert.rejects(api.callEndpoint('match-v5.getReplay', { puuid: 'player' }), /Unknown/);
    assert.equal(requests.length, 2);
    assert.equal(api.getMatchReplaysByPuuid, undefined);
});

test('ME1 uses Europe and merged PH2/TH2 platforms use SG2', async () => {
    for (const region of ['ME1', 'PH2', 'TH2']) {
        const api = client({ region });
        await api.getPlatformStatus();
        await api.getSummonerByPuuid('player');
        await api.getMatch('match');
        await api.getAccountByPuuid('player');
    }
    assert.deepEqual(requests.map(r => r.baseURL), [
        'https://me1.api.riotgames.com', 'https://me1.api.riotgames.com', 'https://europe.api.riotgames.com', 'https://europe.api.riotgames.com',
        'https://sg2.api.riotgames.com', 'https://sg2.api.riotgames.com', 'https://sea.api.riotgames.com', 'https://asia.api.riotgames.com',
        'https://sg2.api.riotgames.com', 'https://sg2.api.riotgames.com', 'https://sea.api.riotgames.com', 'https://asia.api.riotgames.com',
    ]);
});

test('legacy methods preserve rank metrics, paging filters, caps and encode match identifiers', async () => {
    handler = config => config.url.includes('/entries/') ? response(config, [{ queueType: 'RANKED_SOLO_5x5', wins: 3, losses: 1 }]) : config.url.endsWith('/ids') ? response(config, ['id1','id2'].slice(0, config.params.count)) : response(config, {});
    const api = client();
    assert.equal((await api.getRankByPuuid('p')).solo.winRate, 75);
    const matches = await api.getMatchesWithDetailsByPuuid('p', { queue: 420, start: 10 }, undefined, { maxMatches: 2, pageDelayMs: 0, detailDelayMs: 0 });
    assert.equal(matches.matches.length, 2);
    assert.equal(requests[1].params.start, 10);
    assert.equal(requests[1].params.queue, 420);
    await api.getMatchById('a/b?x=1');
    assert.equal(requests.at(-1).url, '/lol/match/v5/matches/a%2Fb%3Fx%3D1');
    await assert.rejects(api.getMatchlistByPuuid('p', { count: 101 }), /count/);
});

test('invalid tournament bodies and credential query parameters fail before network calls', async () => {
    const api = client();
    await assert.rejects(api.createTournamentCodes({ ...codeBody, teamSize: 6 }, 1), /teamSize/);
    await assert.rejects(api.createTournamentCodes(codeBody, 1, 1001), /count/);
    await assert.rejects(api.registerTournament({ providerId: 0 }), /providerId/);
    await assert.rejects(api.registerTournamentProvider({ region: 'EUW', url: 'https://user:pass@example.com' }), /Callback/);
    await assert.rejects(api.registerTournamentProvider({ region: 'BAD', url: 'https://example.com' }), /region/);
    await assert.rejects(api.getMatch('..'), /Path/);
    await assert.rejects(api.callEndpoint('unrecognized'), /Unknown/);
    await assert.rejects(api.getMatch('id', { query: { api_key: 'SECRET' } }), /Credentials/);
    await assert.rejects(api.getMatchlistByPuuid('p', { api_key: 'SECRET' }), /Credentials/);
    assert.equal(requests.length, 0);
});

test('errors and serialized clients contain no credentials or raw upstream payloads', async () => {
    handler = config => fail(config, 403);
    const api = client();
    await assert.rejects(api.getMatch('id'), error => {
        assert.ok(error instanceof RiotAPIError);
        assert.equal(error.status, 403);
        assert.ok(!JSON.stringify(error).includes('SECRET'));
        assert.ok(!error.stack.includes('SECRET'));
        assert.equal(error.config, undefined);
        return true;
    });
    assert.ok(!JSON.stringify(api).includes('SECRET'));
    assert.equal(api.apiKey, undefined);
    assert.equal(api.client, undefined);
    assert.equal(requests.length, 1);
});

test('RSO requires an access token and never sends an API key alongside it', async () => {
    const api = client({ accessToken: undefined });
    await assert.rejects(api.getAccountMe(), /accessToken/);
    await assert.rejects(api.getSummonerMe(), /accessToken/);
    await assert.rejects(api.getRsoMatch('id'), /accessToken/);
    assert.equal(requests.length, 0);
});

test('local rate limits reserve slots across simultaneous callers', async () => {
    const times = [];
    handler = config => { times.push(Date.now()); return response(config); };
    const api = client({ rateLimits: [{ limit: 1, intervalMs: 45 }] });
    await Promise.all([api.getPlatformStatus(), api.getChampionRotation(), api.getPlatformStatus()]);
    assert.ok(times[1] - times[0] >= 35);
    assert.ok(times[2] - times[1] >= 35);
});

test('app and method headers pace calls, including aliases of the same endpoint', async () => {
    const times = [];
    handler = config => { times.push(Date.now()); return response(config, {}, { 'X-Method-Rate-Limit': '1:0.05', 'X-Method-Rate-Limit-Count': '1:0.05' }); };
    const api = client();
    await api.getMatchById('id');
    await api.getMatch('another-id');
    assert.ok(times[1] - times[0] >= 40);
    requests = []; times.length = 0;
    handler = config => { times.push(Date.now()); return response(config, {}, { 'X-App-Rate-Limit': '1:0.05', 'X-App-Rate-Limit-Count': '1:0.05' }); };
    const second = client();
    await second.getPlatformStatus(); await second.getChampionRotation();
    assert.ok(times[1] - times[0] >= 40);
});

test('429 Retry-After is honored and retry exhaustion exposes useful metadata', async () => {
    const times = [];
    handler = config => { times.push(Date.now()); if (times.length === 1) fail(config, 429, { 'retry-after': '0.05', 'x-rate-limit-type': 'application' }); return response(config); };
    await client().getMatch('id');
    assert.equal(times.length, 2);
    assert.ok(times[1] - times[0] >= 40);
    handler = config => fail(config, 429, { 'retry-after': '10', 'x-rate-limit-type': 'method' });
    await assert.rejects(client({ maxRetries: 0 }).getMatch('id'), error => error.status === 429 && error.retryAfterMs === 10000 && error.rateLimitType === 'method');
    await assert.rejects(client({ maxRateLimitWaitMs: 10 }).getMatch('id'), error => error.code === 'RATE_LIMIT_WAIT');
});

test('tournament mutations are never automatically retried; their 429 cooldown also applies to subsequent calls', async () => {
    const times = [];
    handler = config => { times.push(Date.now()); if (times.length === 1) fail(config, 429, { 'retry-after': '0.05' }); return response(config, 1); };
    const api = client();
    await assert.rejects(api.registerTournament({ providerId: 1 }), error => error.status === 429);
    assert.equal(requests.length, 1);
    await api.registerTournament({ providerId: 1 });
    assert.ok(times[1] - times[0] >= 40);
    handler = config => fail(config, 503);
    const before = requests.length;
    await assert.rejects(api.createTournamentCodes(codeBody, 1), error => error.status === 503);
    assert.equal(requests.length - before, 1);
});

test('safe GET retries are bounded and auth/timeout failures are not retried', async () => {
    handler = config => fail(config, 503);
    await assert.rejects(client({ maxRetries: 1 }).getPlatformStatus(), error => error.status === 503);
    assert.equal(requests.length, 2);
    requests = [];
    handler = config => { throw new axios.AxiosError('SECRET', 'ECONNABORTED', config); };
    await assert.rejects(client({ timeoutMs: 25 }).getPlatformStatus(), error => error.code === 'ECONNABORTED');
    assert.equal(requests.length, 1);
    assert.equal(requests[0].timeout, 25);
});

test('cancellation while queued does not let later calls bypass an active request', async () => {
    let finish;
    handler = config => new Promise(resolve => { finish = () => resolve(response(config)); });
    const api = client();
    const first = api.getPlatformStatus();
    await new Promise(resolve => setImmediate(resolve));
    const controller = new AbortController();
    const queued = api.getChampionRotation({ signal: controller.signal });
    controller.abort();
    await assert.rejects(queued, error => error.code === 'ERR_CANCELED');
    handler = config => response(config);
    const third = api.getPlatformStatus();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(requests.length, 1);
    finish(); await first; await third;
    assert.equal(requests.length, 2);
});

test('cancellation interrupts a rate-limit wait', async () => {
    const api = client({ rateLimits: [{ limit: 1, intervalMs: 10000 }] });
    await api.getPlatformStatus();
    const controller = new AbortController();
    const pending = api.getPlatformStatus({ signal: controller.signal });
    setTimeout(() => controller.abort(), 15);
    await assert.rejects(pending, error => error.code === 'ERR_CANCELED');
    assert.equal(requests.length, 1);
});

test('constructor and Data Dragon input validation rejects invalid configuration', () => {
    for (const options of [{ timeoutMs: 0 }, { maxRetries: -1 }, { maxRetries: 0.5 }, { rateLimits: [{ limit: 0, intervalMs: 1 }] }]) assert.throws(() => client(options));
    assert.throws(() => new DataDragon('../bad'));
    assert.throws(() => new DataDragon(null, '../../bad'));
});

test('token-only clients authenticate RSO and reject API-key operations', async () => {
    const api = new RiotAPI({ apiKey: '', accessToken: 'OAUTH_SECRET', rateLimits: [] });
    await api.getAccountMe();
    assert.equal(requests[0].headers.get('Authorization'), 'Bearer OAUTH_SECRET');
    assert.equal(requests[0].headers.toJSON()['X-Riot-Token'], undefined);
    await assert.rejects(api.getPlatformStatus(), /apiKey is required/);
    assert.equal(requests.length, 1);
});

test('mutable Data Dragon inputs and malformed version responses cannot change request routing', async () => {
    const dd = new DataDragon('16.1.1');
    dd.locale = '../../evil';
    await assert.rejects(dd.getChampions(), /locale/);
    assert.equal(requests.length, 0);
    handler = config => response(config, ['../evil']);
    await assert.rejects(new DataDragon().getItems(), /resolve latest/);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].maxRedirects, 0);
});

test('transport rejects non-Riot targets before attaching credentials', async () => {
    const { RiotTransport } = require('../dist/transport');
    const transport = new RiotTransport('SECRET', { rateLimits: [] });
    for (const url of ['http://euw1.api.riotgames.com/x', 'https://euw1.api.riotgames.com.evil.example/x', 'https://evil.example/x', 'https://user:pass@euw1.api.riotgames.com/x', 'https://euw1.api.riotgames.com:444/x']) {
        await assert.rejects(transport.request({ method: 'GET', url }), /Invalid Riot API host/);
    }
    assert.equal(requests.length, 0);
});

test('method cooldown does not throttle other methods or other routing hosts', async () => {
    handler = config => fail(config, 429, { 'retry-after': '10', 'x-rate-limit-type': 'method' });
    const api = client({ maxRetries: 0, maxRateLimitWaitMs: 10 });
    await assert.rejects(api.getMatchById('id'), error => error.status === 429);
    handler = config => response(config);
    await api.getMatchTimeline('id');
    await api.getMatch('id', { region: 'AMERICAS' });
    await assert.rejects(api.getMatch('another-id'), error => error.code === 'RATE_LIMIT_WAIT');
    assert.equal(requests.length, 3);
});

test('inherited Axios authentication headers cannot mix credentials', async () => {
    const common = axios.defaults.headers.common;
    const previousAuthorization = common.Authorization;
    const previousKey = common['X-Riot-Token'];
    try {
        common.Authorization = 'Bearer inherited-secret';
        common['X-Riot-Token'] = 'inherited-key';
        const api = client();
        await api.getAccountMe();
        await api.getPlatformStatus();
        assert.equal(requests[0].headers.toJSON()['X-Riot-Token'], undefined);
        assert.equal(requests[0].headers.toJSON().Authorization, 'Bearer OAUTH_SECRET');
        assert.equal(requests[1].headers.toJSON().Authorization, undefined);
        assert.equal(requests[1].headers.toJSON()['X-Riot-Token'], 'SECRET');
    } finally {
        if (previousAuthorization === undefined) delete common.Authorization;
        else common.Authorization = previousAuthorization;
        if (previousKey === undefined) delete common['X-Riot-Token'];
        else common['X-Riot-Token'] = previousKey;
    }
});

test('match ID iterator pages lazily, deduplicates overlap, respects offsets, filters and limits', async () => {
    handler = config => response(config, config.params.start === 7 ? ['a', 'b'] : ['b', 'c']);
    const api = client();
    const stream = api.iterateMatchIds('puuid', { pageSize: 2, maxMatches: 3, region: 'AMERICAS', query: { start: 7, queue: 420 } });
    assert.equal(requests.length, 0);
    assert.equal((await stream.next()).value, 'a');
    assert.equal(requests.length, 1);
    assert.equal((await stream.next()).value, 'b');
    assert.equal((await stream.next()).value, 'c');
    assert.equal((await stream.next()).done, true);
    assert.deepEqual(requests.map(r => r.params), [{ start: 7, queue: 420, count: 2 }, { start: 9, queue: 420, count: 1 }]);
    assert.equal(requests[0].baseURL, 'https://americas.api.riotgames.com');
});

test('match iterators stop on short/empty/repeated pages and early break skips future details', async () => {
    handler = config => response(config, config.url.endsWith('/ids') ? ['a', 'b'] : { metadata: { matchId: config.url.split('/').at(-1) } });
    const api = client();
    for await (const match of api.iterateMatches('puuid', { pageSize: 2 })) {
        assert.equal(match.metadata.matchId, 'a'); break;
    }
    assert.equal(requests.length, 2);
    requests.length = 0;
    const ids = [];
    for await (const id of api.iterateMatchIds('puuid', { pageSize: 2 })) ids.push(id);
    assert.deepEqual(ids, ['a', 'b']);
    assert.equal(requests.length, 2); // Repeated page terminates.
    handler = config => response(config, []);
    assert.equal((await api.iterateMatchIds('puuid').next()).done, true);
});

test('match history validates bounds and cancellation during pacing', async () => {
    const api = client();
    for (const options of [{ pageSize: 0 }, { pageSize: 101 }, { maxMatches: -1 }, { maxMatches: NaN }, { delayMs: Infinity }, { query: { start: -1 } }]) {
        await assert.rejects(api.iterateMatchIds('puuid', options).next());
    }
    assert.equal((await api.iterateMatchIds('puuid', { maxMatches: 0 }).next()).done, true);
    const controller = new AbortController();
    handler = config => response(config, ['a']);
    const iterator = api.iterateMatchIds('puuid', { pageSize: 1, delayMs: 10000, signal: controller.signal });
    await iterator.next();
    const pending = iterator.next();
    controller.abort();
    await assert.rejects(pending, { code: 'ERR_CANCELED' });
    assert.equal(requests.length, 1);
});

test('cache is opt-in, bounded, expiring, isolated and returns independent data', async t => {
    let now = Date.now();
    t.mock.method(Date, 'now', () => now);
    handler = config => response(config, { metadata: { matchId: config.url } });
    const uncached = client();
    await uncached.getMatch('a'); await uncached.getMatch('a');
    assert.equal(requests.length, 2);
    requests.length = 0;
    const api = client({ cache: { ttlMs: 30, maxEntries: 1 } });
    const first = await api.getMatch('a'); first.metadata.matchId = 'modified';
    assert.notEqual((await api.getMatch('a')).metadata.matchId, 'modified');
    assert.equal(requests.length, 1);
    await api.getMatch('b'); await api.getMatch('a');
    assert.equal(requests.length, 3);
    now += 31;
    await api.getMatch('a');
    assert.equal(requests.length, 4);
    await api.getMatch('a', { cache: false });
    assert.equal(requests.length, 5);
    api.clearCache(); await api.getMatch('a');
    await client({ apiKey: 'OTHER', cache: true }).getMatch('a');
    assert.equal(requests.length, 7);
    await assert.rejects(api.getMatch('a', { query: { api_key: undefined } }), /Credentials/);
});

test('cache keys include query and region; aliases and query ordering share cached responses', async () => {
    handler = config => response(config, []);
    const api = client({ cache: true });
    await api.getMatchIdsByPuuid('p', { query: { count: 5, start: 1 } });
    await api.getMatchIdsByPuuid('p', { query: { start: 1, count: 5 } });
    assert.equal(requests.length, 1);
    await api.getMatchIdsByPuuid('p', { query: { count: 6, start: 1 } });
    await api.getMatchIdsByPuuid('p', { region: 'AMERICAS', query: { count: 5, start: 1 } });
    await api.getAccountByPuuid('p'); await api.getEsportsAccountByPuuid('p');
    assert.equal(requests.length, 4);
});

test('mutations and failures are never cached', async () => {
    const api = client({ cache: true, deduplicate: true, maxRetries: 0 });
    handler = config => fail(config, 503);
    await assert.rejects(api.getMatch('a')); await assert.rejects(api.getMatch('a'));
    assert.equal(requests.length, 2);
    handler = config => response(config, 1);
    await Promise.all([api.registerTournamentStub({ providerId: 1 }), api.registerTournamentStub({ providerId: 1 })]);
    assert.equal(requests.length, 4);
    for (const options of [{ cache: { ttlMs: 0 } }, { cache: { maxEntries: 0 } }, { cache: { maxEntries: 1.5 } }]) assert.throws(() => client(options));
});

test('deduplication shares GET work and isolates subscriber cancellation and response mutation', async () => {
    let release;
    handler = config => new Promise(resolve => { release = () => resolve(response(config, { metadata: { matchId: 'a' } })); });
    const api = client({ deduplicate: true });
    const controller = new AbortController();
    const canceled = api.getMatch('a', { signal: controller.signal });
    const second = api.getMatch('a');
    const third = api.getMatch('a');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(requests.length, 1);
    controller.abort();
    await assert.rejects(canceled, { code: 'ERR_CANCELED' });
    assert.equal(requests[0].signal.aborted, false);
    release();
    const [a, b] = await Promise.all([second, third]);
    a.metadata.matchId = 'mutated'; assert.equal(b.metadata.matchId, 'a');
    handler = config => response(config, {});
    await api.getMatch('a');
    assert.equal(requests.length, 2); // No cache enabled.
});

test('canceling every subscriber aborts shared transport and permits a fresh request', async () => {
    handler = config => new Promise((resolve, reject) => {
        config.signal.addEventListener('abort', () => reject(new axios.CanceledError()), { once: true });
    });
    const api = client({ deduplicate: true, cache: true });
    const a = new AbortController(); const b = new AbortController();
    const first = api.getMatch('a', { signal: a.signal });
    const second = api.getMatch('a', { signal: b.signal });
    await new Promise(resolve => setImmediate(resolve));
    a.abort(); b.abort();
    await Promise.all([assert.rejects(first, { code: 'ERR_CANCELED' }), assert.rejects(second, { code: 'ERR_CANCELED' })]);
    assert.equal(requests[0].signal.aborted, true);
    handler = config => response(config, { ok: true });
    assert.deepEqual(await api.getMatch('a'), { ok: true });
    assert.equal(requests.length, 2);
});

test('cache entries isolate authentication mode and evict the least recently used response', async () => {
    const { RiotTransport } = require('../dist/transport');
    const transport = new RiotTransport('SECRET', { accessToken: 'OAUTH_SECRET', cache: true, rateLimits: [] });
    const config = { url: 'https://europe.api.riotgames.com/riot/account/v1/accounts/me', method: 'GET' };
    handler = config => response(config, { mode: config.headers.Authorization ? 'rso' : 'key' });
    for (let i = 0; i < 2; i++) {
        assert.equal((await transport.request(config, true)).data.mode, 'rso');
        assert.equal((await transport.request(config, false)).data.mode, 'key');
    }
    assert.equal(requests.length, 2);
    await assert.rejects(transport.request({ ...config, params: { api_key: undefined } }, true), /Credentials/);
    await assert.rejects(new RiotTransport('', { cache: true }).request(config), /apiKey/);
    requests.length = 0;
    const api = client({ cache: { maxEntries: 2 } });
    await api.getMatch('a'); await api.getMatch('b'); await api.getMatch('a');
    await api.getMatch('c'); await api.getMatch('a'); await api.getMatch('b');
    assert.equal(requests.length, 4);
});

test('cache bypass requests share only with other bypass callers', async () => {
    const releases = [];
    handler = config => new Promise(resolve => releases.push(() => resolve(response(config, { version: releases.length }))));
    const api = client({ cache: true, deduplicate: true });
    const bypass = api.getMatch('a', { cache: false });
    const bypassAgain = api.getMatch('a', { cache: false });
    const normal = api.getMatch('a');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(requests.length, 1);
    releases[0]();
    await Promise.all([bypass, bypassAgain]);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(requests.length, 2);
    releases[1]();
    await normal;
    await api.getMatch('a');
    assert.equal(requests.length, 2);
});

test('Data Dragon discovers versions and exposes typed content, modes and validated asset paths', async () => {
    handler = config => response(config, config.url.endsWith('/api/versions.json') ? ['16.24.1'] : { url: config.url });
    const dd = new DataDragon();
    const [champions, items] = await Promise.all([dd.getChampions(), dd.getItems()]);
    assert.equal(requests.filter(r => r.url.endsWith('/api/versions.json')).length, 1);
    assert.match(champions.url, /16\.24\.1\/data\/en_US\/champion.json$/);
    assert.match(items.url, /item.json$/);
    dd.locale = 'fr_FR'; dd.version = '16.23.1';
    assert.match((await dd.getChampion('Jade_Ahri', { mode: 'classic' })).url, /16\.23\.1\/data\/fr_FR\/mode\/classic\/champion\/Jade_Ahri.json$/);
    for (const [method, file] of [['getSummonerSpells','summoner'],['getRunes','runesReforged'],['getProfileIcons','profileicon'],['getMaps','map']]) {
        assert.equal((await dd[method]()).url, `https://ddragon.leagueoflegends.com/cdn/16.23.1/data/fr_FR/${file}.json`);
    }
    assert.deepEqual(await dd.getVersions(), ['16.24.1']);
    assert.match((await dd.getLanguages()).url, /cdn\/languages.json$/);
    assert.match((await dd.getRealm('NA')).url, /realms\/na.json$/);
    assert.equal(await dd.getAssetUrl('champion', 'Jade_Ahri.png', { mode: 'classic' }), 'https://ddragon.leagueoflegends.com/cdn/16.23.1/img/mode/classic/champion/Jade_Ahri.png');
    assert.equal(dd.getRuneIconUrl('perk-images/Styles/7200_Domination.png'), 'https://ddragon.leagueoflegends.com/cdn/img/perk-images/Styles/7200_Domination.png');
    for (const call of [() => dd.getChampion('../Ahri'), () => dd.getChampions({ mode: '../evil' }), () => dd.getRealm('../na'), () => dd.getAssetUrl('evil','Ahri.png'), () => dd.getAssetUrl('champion','../Ahri.png')]) await assert.rejects(async () => call(), /Invalid Data Dragon/);
    assert.throws(() => dd.getRuneIconUrl('https://evil.example/a.png'), /Invalid/);
    assert.ok(requests.every(r => r.maxRedirects === 0 && r.timeout === 10000));
});

test('Data Dragon can retry failed version discovery and validates changes while discovery is pending', async () => {
    const dd = new DataDragon();
    handler = config => response(config, ['invalid']);
    await assert.rejects(dd.getItems(), /resolve latest/);
    handler = config => response(config, config.url.endsWith('/api/versions.json') ? ['16.24.1'] : {});
    await dd.getItems();
    assert.equal(dd.version, '16.24.1');
    const pending = new DataDragon();
    let release;
    handler = config => new Promise(resolve => { release = () => resolve(response(config, ['16.24.1'])); });
    const request = pending.getItems();
    await new Promise(resolve => setImmediate(resolve));
    pending.locale = '../bad'; release();
    await assert.rejects(request, /Invalid Data Dragon/);
});

test('request telemetry reports retries, header limits, completion and detached snapshots without secrets', async () => {
    const events = [];
    const api = client({ onEvent: event => { events.push(event); } });
    handler = config => requests.length === 1 ? fail(config, 429, { 'retry-after': '0.001', 'x-rate-limit-type': 'method' }) : response(config, {}, { 'x-app-rate-limit': '10:1', 'x-app-rate-limit-count': '2:1', 'x-method-rate-limit': '5:1', 'x-method-rate-limit-count': '1:1' });
    await api.getMatch('PRIVATE_PLAYER_MATCH');
    assert.deepEqual(events.filter(e => e.type === 'request:attempt').map(e => e.attempt), [1, 2]);
    assert.equal(events.find(e => e.type === 'request:retry').status, 429);
    assert.equal(events[0].type, 'request:start');
    assert.equal(events.at(-1).type, 'request:end');
    assert.equal(events.at(-1).status, 200);
    assert.ok(events.every(e => e.requestId === 1 && e.endpoint === 'match-v5.getMatch' && e.host === 'europe.api.riotgames.com'));
    assert.ok(events.some(e => e.type === 'rate-limit:update'));
    const snapshot = api.getRateLimitState();
    assert.equal(snapshot.find(s => s.scope === 'app').count, 2);
    snapshot[0].count = 999;
    assert.equal(api.getRateLimitState().find(s => s.scope === 'app').count, 2);
    assert.doesNotMatch(JSON.stringify(events), /PRIVATE_PLAYER_MATCH|SECRET|Authorization|X-Riot-Token/);
});

test('telemetry identifies cache hits and deduplicated subscribers and isolates hook failures', async () => {
    const events = [];
    const api = client({ cache: true, deduplicate: true, onEvent: async event => { events.push(event); throw new Error('observer failure'); } });
    await Promise.all([api.getMatch('one'), api.getMatch('one')]);
    await api.getMatch('one');
    assert.equal(requests.length, 1);
    assert.equal(events.filter(e => e.type === 'request:deduplicated').length, 1);
    assert.equal(events.filter(e => e.type === 'cache:hit').length, 1);
    assert.equal(events.filter(e => e.type === 'request:end').length, 3);
    assert.equal(new Set(events.filter(e => e.type === 'request:start').map(e => e.requestId)).size, 3);
    await client({ onEvent: () => { throw new Error('sync observer failure'); } }).getMatch('two');
});

test('telemetry reports errors, queued cancellation and rate-limit waits', async () => {
    const events = [];
    const api = client({ maxRetries: 0, onEvent: event => { events.push(event); }, rateLimits: [{ limit: 1, intervalMs: 20 }] });
    await api.getMatch('one');
    await api.getMatch('two');
    assert.ok(events.some(e => e.type === 'rate-limit:wait' && e.delayMs > 0));
    const controller = new AbortController();
    let release;
    handler = config => new Promise(resolve => { release = () => resolve(response(config)); });
    const first = api.getMatch('three');
    while (!release) await new Promise(resolve => setTimeout(resolve, 5));
    const canceled = api.getMatch('four', { signal: controller.signal });
    controller.abort();
    await assert.rejects(canceled, e => e.code === 'ERR_CANCELED');
    release(); await first;
    assert.equal(events.find(e => e.type === 'request:error').code, 'ERR_CANCELED');
    assert.equal(events.filter(e => e.type === 'request:start').length, events.filter(e => e.type === 'request:end' || e.type === 'request:error').length);
});
