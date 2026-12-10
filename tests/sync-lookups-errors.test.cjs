const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const sdk = require('../dist');
const { RiotAPIError, DataDragon, syncMatches } = sdk;
const { createMockRiotAPI, createMatchFixture } = require('../dist/testing');

test('error helpers narrow genuine SDK errors by status and stable codes', () => {
    const kinds = new Map([[400, 'request'], [401, 'authentication'], [403, 'authentication'], [404, 'not-found'], [429, 'rate-limit'], [500, 'upstream'], [501, 'upstream'], [503, 'upstream'], [200, 'unknown']]);
    for (const [status, kind] of kinds) {
        const error = new RiotAPIError('safe', { status, retryAfterMs: 123 });
        assert.equal(sdk.getRiotErrorKind(error), kind);
        assert.equal(sdk.isRiotAPIError(error), true);
        assert.equal(sdk.isAuthenticationError(error), kind === 'authentication');
        assert.equal(sdk.isNotFoundError(error), kind === 'not-found');
        assert.equal(sdk.isRateLimitError(error), kind === 'rate-limit');
        assert.equal(sdk.isUpstreamError(error), kind === 'upstream');
        assert.equal(sdk.isRetryableError(error), [429, 500, 502, 503, 504].includes(status));
    }
    for (const value of [null, undefined, {}, { status: 429 }, new Error('403')]) {
        assert.equal(sdk.isRiotAPIError(value), false);
        assert.equal(sdk.getRiotErrorKind(value), 'unknown');
        assert.equal(sdk.isRetryableError(value), false);
    }
    for (const code of ['ECONNABORTED', 'ETIMEDOUT']) assert.equal(sdk.getRiotErrorKind(new RiotAPIError('timeout', { code })), 'timeout');
    assert.equal(sdk.getRiotErrorKind(new RiotAPIError('cancel', { code: 'ERR_CANCELED', status: 503 })), 'canceled');
});

function history(pages) {
    const queries = [], saved = [];
    const api = createMockRiotAPI({
        'match-v5.getMatchIdsByPUUID': request => { queries.push(request.query); return pages(request.query); },
        'match-v5.getMatch': request => createMatchFixture({ metadata: { matchId: request.params.matchId } }),
    });
    return { api, queries, saved, onMatch: (_match, id) => { saved.push(id); } };
}

test('incremental sync pins windows and suppresses overlap while accepting late arrivals', async () => {
    const h = history(q => q.endTime === 1000 ? ['old', 'shared'] : ['new', 'shared', 'late']);
    let state = await h.api.syncMatches('player', { query: { startTime: 100, queue: 420 }, endTime: 1000, overlapSeconds: 120, onMatch: h.onMatch });
    assert.equal(state.syncedThrough, 1000);
    assert.equal(state.active, undefined);
    assert.deepEqual(h.queries[0], { startTime: 100, queue: 420, endTime: 1000, start: 0, count: 100 });
    state = await h.api.syncMatches('player', { checkpoint: JSON.parse(JSON.stringify(state)), endTime: 1100, onMatch: h.onMatch });
    assert.deepEqual(h.saved, ['old', 'shared', 'new', 'late']);
    assert.equal(h.queries[1].startTime, 880);
    assert.equal(state.syncedThrough, 1100);
    assert.deepEqual(state.recentIds, ['new', 'shared', 'late']);
});

test('partial sync resumes its pinned window before advancing and detaches snapshots', async () => {
    const h = history(() => ['a', 'b', 'c']);
    const snapshots = [];
    const first = await h.api.syncMatches('player', { endTime: 1000, maxMatches: 1, onMatch: h.onMatch, onCheckpoint: cp => { snapshots.push(structuredClone(cp)); cp.recentIds.push('tampered'); } });
    assert.equal(first.syncedThrough, null);
    assert.deepEqual(first.active.checkpoint.pendingIds, ['b', 'c']);
    assert.deepEqual(first.active.seenIds, ['a']);
    assert.deepEqual(first.recentIds, []);
    const second = await h.api.syncMatches('player', { checkpoint: first, onMatch: h.onMatch });
    assert.equal(second.syncedThrough, 1000);
    assert.deepEqual(h.saved, ['a', 'b', 'c']);
    assert.equal(h.queries.length, 1);
    assert.deepEqual(first.active.checkpoint.pendingIds, ['b', 'c']);
    assert.ok(snapshots.length >= 3);
});

test('failed match persistence preserves replay and does not advance the watermark', async () => {
    const h = history(() => ['a', 'b']);
    let durable;
    await assert.rejects(h.api.syncMatches('player', { endTime: 1000,
        onMatch: (_match, id) => { if (id === 'b') throw new Error('storage unavailable'); h.saved.push(id); },
        onCheckpoint: cp => { durable = structuredClone(cp); },
    }), /storage unavailable/);
    assert.equal(durable.syncedThrough, null);
    assert.deepEqual(durable.active.checkpoint.pendingIds, ['b']);
    await h.api.syncMatches('player', { checkpoint: durable, onMatch: h.onMatch });
    assert.deepEqual(h.saved, ['a', 'b']);
});

test('failed checkpoint persistence replays unacknowledged storage; finalization can resume', async () => {
    const h = history(() => ['a']);
    let durable;
    await assert.rejects(h.api.syncMatches('player', { endTime: 1000, onMatch: h.onMatch,
        onCheckpoint: cp => { if (cp.active?.checkpoint.imported) throw new Error('checkpoint failed'); durable = structuredClone(cp); },
    }), /checkpoint failed/);
    assert.deepEqual(durable.active.seenIds, []);
    assert.deepEqual(durable.active.checkpoint.pendingIds, ['a']);
    await assert.rejects(h.api.syncMatches('player', { checkpoint: durable, onMatch: h.onMatch,
        onCheckpoint: cp => { if (!cp.active) throw new Error('final failed'); durable = structuredClone(cp); },
    }), /final failed/);
    assert.equal(durable.active.checkpoint.done, true);
    const done = await h.api.syncMatches('player', { checkpoint: durable, onMatch: h.onMatch });
    assert.deepEqual(h.saved, ['a', 'a']);
    assert.equal(done.syncedThrough, 1000);
});

test('empty windows advance; sync rejects identity/filter/window drift and cancellation', async () => {
    const h = history(() => []);
    const first = await h.api.syncMatches('player', { query: { queue: 420 }, endTime: 1000, onMatch() {} });
    assert.equal(first.syncedThrough, 1000);
    for (const changes of [{ region: 'NA1' }, { overlapSeconds: 0 }, { query: { queue: 400 } }, { endTime: 999 }, { checkpoint: { ...first, recentIds: [null] } }, { checkpoint: { ...first, query: null } }]) {
        await assert.rejects(h.api.syncMatches('player', { checkpoint: first, ...changes, onMatch() {} }));
    }
    await assert.rejects(h.api.syncMatches('other', { checkpoint: first, onMatch() {} }));
    for (const query of [{ start: 1 }, { endTime: 20 }, { startTime: -1 }, { type: 'invalid' }]) await assert.rejects(h.api.syncMatches('player', { query, onMatch() {} }));
    await assert.rejects(h.api.syncMatches('player', { signal: AbortSignal.abort(), onMatch() {} }), e => e.code === 'ERR_CANCELED');
    const partial = await h.api.syncMatches('player', { endTime: 1000, maxMatches: 0, onMatch() {} });
    await assert.rejects(h.api.syncMatches('player', { checkpoint: partial, endTime: 1001, onMatch() {} }), /endTime/);
    await assert.rejects(syncMatches(h.api, 'player', { onMatch() {} }), /options/);
});

const original = axios.defaults.adapter;
let urls;
beforeEach(() => {
    urls = [];
    axios.defaults.adapter = async config => {
        urls.push(config);
        let data;
        if (config.url.endsWith('/versions.json')) data = ['16.2.1', '16.1.2', '16.1.1'];
        else if (config.url.endsWith('/champion.json')) data = { data: { Aatrox: { key: '266', name: 'Aatrox' } } };
        else if (config.url.endsWith('/item.json')) data = { data: { 1001: { name: 'Boots' } } };
        else if (config.url.endsWith('/summoner.json')) data = { data: { SummonerFlash: { key: '4', name: 'Flash' } } };
        else if (config.url.endsWith('/runesReforged.json')) data = [{ id: 8000, name: 'Precision', slots: [{ runes: [{ id: 8005, name: 'Press the Attack' }] }] }];
        else throw new Error('Unexpected request');
        return { config, data, headers: {}, status: 200, statusText: 'OK' };
    };
});
afterEach(() => { axios.defaults.adapter = original; });

test('Data Dragon ID lookups use numeric keys, nested runes and pinned patch/locale', async () => {
    const dd = await new DataDragon(null, 'fr_FR', { cache: true }).forMatch({ info: { gameVersion: '16.1.123' } });
    assert.equal((await dd.findChampion(266)).name, 'Aatrox');
    assert.equal((await dd.findChampion('0266')).name, 'Aatrox');
    assert.equal((await dd.findItem(1001)).name, 'Boots');
    assert.equal((await dd.findSummonerSpell('4')).name, 'Flash');
    assert.equal((await dd.findRune(8005)).name, 'Press the Attack');
    assert.equal((await dd.findRunePath(8000)).name, 'Precision');
    assert.equal(await dd.findChampion(999), undefined);
    assert.equal(await dd.findItem(0), undefined);
    assert.equal(await dd.findRune(8000), undefined);
    assert.equal(await dd.findRunePath(8005), undefined);
    assert.equal(await dd.findSummonerSpell(0), undefined);
    assert.ok(urls.slice(1).every(c => c.url.includes('/16.1.2/data/fr_FR/')));
    assert.equal(urls.filter(c => c.url.endsWith('/champion.json')).length, 1);
    assert.equal(urls.filter(c => c.url.endsWith('/runesReforged.json')).length, 1);
});

test('lookups reject invalid IDs before sending requests and pass request controls', async () => {
    const dd = new DataDragon('16.1.1');
    for (const method of ['findChampion', 'findItem', 'findSummonerSpell', 'findRune', 'findRunePath']) {
        for (const id of [-1, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1, '', '../foo', 'Aatrox', null]) await assert.rejects(dd[method](id), /numeric ID/);
    }
    assert.equal(urls.length, 0);
    await dd.findChampion(266, { mode: 'classic', priority: 7, cache: false });
    assert.ok(urls[0].url.includes('/mode/classic/champion.json'));
    assert.equal(urls[0].priority, 7);
    await assert.rejects(dd.findItem(1001, { signal: AbortSignal.abort() }), e => e.code === 'ERR_CANCELED');
});
