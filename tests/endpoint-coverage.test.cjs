const { test } = require('node:test');
const assert = require('node:assert/strict');
const checker = import('../scripts/check-endpoint-coverage.mjs');

test('reference parser scopes authentication to each operation', async () => {
    const { parseOperations } = await checker;
    const html = `<ul class="operations">
      <li class="get operation" id="_replays">
        <a href="#match-v5/GET_getReplayByAccessToken">GET</a>
        <a href="#match-v5/GET_getReplayByAccessToken">/lol/match/v5/matches/replays</a>
        <h4>Header Parameters</h4><input name="Authorization" type="text">
      </li>
      <li class="get operation" id="_match">
        <a href="#match-v5/GET_getMatch">/lol/match/v5/matches/{matchId}</a>
      </li></ul>`;
    assert.deepEqual(parseOperations('match-v5', html), [
        { id: 'match-v5.getReplayByAccessToken', method: 'GET', path: '/lol/match/v5/matches/replays', rso: true },
        { id: 'match-v5.getMatch', method: 'GET', path: '/lol/match/v5/matches/{matchId}', rso: false },
    ]);
    assert.throws(() => parseOperations('match-v5', '<html>Unexpected response</html>'), /No operations/);
    assert.throws(() => parseOperations('account-v1', html), /Cannot parse/);
});

test('drift comparison reports replacements and method, path and authentication changes', async () => {
    const { compareOperations } = await checker;
    const oldReplay = { id: 'match-v5.getReplay', method: 'GET', path: '/old', rso: false };
    const replay = { ...oldReplay, id: 'match-v5.getReplayByAccessToken', path: '/replays', rso: true };
    assert.deepEqual(compareOperations([oldReplay], [replay]), [
        'Missing: match-v5.getReplayByAccessToken GET /replays',
        'Removed from reference: match-v5.getReplay',
    ]);
    assert.deepEqual(compareOperations([replay], [replay]), []);
    assert.deepEqual(compareOperations([replay], [{ ...replay, method: 'POST', path: '/new', rso: false }]), [
        'Changed: match-v5.getReplayByAccessToken (method: GET -> POST, path: /replays -> /new, rso: true -> false)',
    ]);
    assert.deepEqual(compareOperations([replay], [{ ...replay, rso: false }]), [
        'Changed: match-v5.getReplayByAccessToken (rso: true -> false)',
    ]);
});
