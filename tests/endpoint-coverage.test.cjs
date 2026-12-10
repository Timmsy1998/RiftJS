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

const referenceHtml = (family = 'match-v5') => `<li class="get operation">
<a href="#${family}/GET_getMatch">/lol/match/v5/matches/{matchId}</a>
<h4>Return value: MatchDto</h4>
<h4>Query Parameters</h4><table><tr><th>Name</th></tr>
<tr><td>count<div class="required">required</div></td><td><select><option></option><option>10</option><option>20</option></select></td><td>int</td><td>description</td></tr></table>
<h4>Header Parameters</h4><table><tr><td>Authorization</td><td><input name="Authorization"></td><td>string</td><td>secret</td></tr></table>
<h4>Response Classes</h4><h5>MatchDto</h5><p>Description may appear here.</p>
<table><tr><td>ids</td><td>List[long]</td><td>description</td></tr></table></li>`;

test('reference signatures preserve parameters, authentication, models and void responses', async () => {
    const { parseReference } = await checker;
    const [operation] = parseReference('match-v5', referenceHtml()).operations;
    assert.deepEqual(operation.parameters, { query: { count: { type: 'int', required: true, values: ['10', '20'] } } });
    assert.equal(operation.rso, true);
    assert.equal(operation.response, 'MatchDto');
    assert.deepEqual(operation.models, { MatchDto: { ids: 'List[long]' } });
    assert.throws(() => parseReference('match-v5', referenceHtml().replace('</table>', '</broken>')), /Cannot parse all parameter/);
    assert.throws(() => parseReference('match-v5', referenceHtml().replace('<h5>MatchDto</h5>', '<h5>Missing</h5><h5>MatchDto</h5>')), /Cannot parse all models/);
    const html = '<li class="put operation"><a href="#tournament-v5/PUT_updateCode">/codes/{code}</a><h4>Response Classes</h4><div class="block response_body"></div></li>';
    assert.equal(parseReference('tournament-v5', html).operations[0].response, 'void');
});

test('schema drift identifies field, parameter, enum and response changes with before/after values', async () => {
    const { parseReference, compareReference } = await checker;
    const before = parseReference('match-v5', referenceHtml());
    const after = structuredClone(before);
    after.operations[0].models.MatchDto.ids = 'List[string]';
    after.operations[0].parameters.query.count.required = false;
    after.operations[0].parameters.query.count.values.push('30');
    after.operations[0].response = 'OtherDto';
    const changes = compareReference(before, after, 'match-v5');
    assert.equal(changes.length, 4);
    assert.deepEqual(changes.find(c => c.path.endsWith('.ids')), {
        kind: 'changed', path: 'match-v5.operations.match-v5.getMatch.models.MatchDto.ids', before: 'List[long]', after: 'List[string]',
    });
    assert.deepEqual(compareReference(before, before), []);
    after.operations = [];
    assert.equal(compareReference(before, after)[0].kind, 'removed');
});

test('reports discover new families and retain verified results when another family fails', async () => {
    const { parseReference, collectReport, formatReport } = await checker;
    const names = ['account-v1', ...Array.from({ length: 9 }, (_, i) => `test-v${i}`)];
    const baseline = { families: Object.fromEntries(names.slice(0, -1).map(name => [name, parseReference(name, referenceHtml(name))])) };
    baseline.families['removed-v1'] = { operations: [] };
    const catalog = names.flatMap(name => parseReference(name, referenceHtml(name)).operations);
    let fail = false;
    const fetchReference = async url => ({
        text: async () => names.slice(1).map(name => `<div api-name="${name}"><span class="api_desc">League of Legends API</span>`).join(''),
        json: async () => {
            if (fail && url.endsWith('test-v0')) throw new Error('upstream unavailable');
            return { html: referenceHtml(url.split('/').at(-1)) };
        },
    });
    const report = await collectReport({ catalog, baseline, fetchReference, now: new Date('2026-12-10T00:00:00Z') });
    assert.equal(report.complete, true);
    assert.equal(report.summary.operations, 10);
    assert.equal(report.summary.changes, 2);
    assert.equal(report.families.find(f => f.family === 'test-v8').changes[0].kind, 'added');
    assert.equal(report.families.find(f => f.family === 'removed-v1').changes[0].kind, 'removed');
    fail = true;
    const partial = await collectReport({ catalog, baseline, fetchReference });
    assert.equal(partial.complete, false);
    assert.equal(partial.summary.errors, 1);
    assert.equal(partial.summary.operations, 9);
    assert.match(formatReport(partial), /INCOMPLETE.*\nERROR test-v0:/s);
    const unavailable = await collectReport({ catalog, baseline, fetchReference: async () => { throw new Error('offline'); } });
    assert.equal(unavailable.complete, false);
    assert.match(formatReport(unavailable), /offline/);
    const invalid = await collectReport({ catalog, baseline, fetchReference: async () => ({ text: async () => '<html>changed format</html>' }) });
    assert.match(invalid.errors[0].message, /cannot verify API families/);
});
