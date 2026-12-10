import { RiotAPI, RiotAPIError, DataDragon, RIOT_ENDPOINTS } from '../dist';
import type { TournamentCodeParameters, RiotEndpointId, EndpointOptions } from '../dist';

const riot = new RiotAPI({ apiKey: 'test-key', rateLimits: [{ limit: 10, intervalMs: 1000 }] });
const options: EndpointOptions = { region: 'AMERICAS', query: { count: 5 }, signal: new AbortController().signal };
const matches: Promise<string[]> = riot.getMatchIdsByPuuid('puuid', options);
const score: Promise<number> = riot.getChampionMasteryScoreByPuuid('puuid');
const provider: Promise<number> = riot.registerTournamentStubProvider({ region: 'EUW', url: 'https://example.com/callback' });
const body: TournamentCodeParameters = { teamSize: 5, mapType: 'SUMMONERS_RIFT', pickType: 'TOURNAMENT_DRAFT', spectatorType: 'ALL' };
const codes: Promise<string[]> = riot.createTournamentCodes(body, 1, undefined, { region: options.region });
const updated: Promise<void> = riot.updateTournamentCode('code', { allowedParticipants: ['puuid'] });
const id: RiotEndpointId = 'match-v5.getMatch';
const typed = riot.callEndpoint<{ metadata: { matchId: string } }>(id, { matchId: 'NA1_123' });
typed.then(match => { const matchId: string = match.metadata.matchId; return matchId; });
new RiotAPI({ accessToken: 'test-token' }).getAccountMe();
new RiotAPI({ accessToken: 'test-token', region: 'ME1' }).getMatchReplays({ region: 'EUROPE' });
riot.callEndpoint('match-v5.getReplayByAccessToken');
// @ts-expect-error Riot removed the PUUID replay operation.
riot.callEndpoint('match-v5.getReplay');
// @ts-expect-error Replays identify the player through RSO, with no PUUID argument.
riot.getMatchReplays('puuid');
riot.getAccountByRiotId('Name#Tag');
riot.getMatchesWithDetailsByPuuid('puuid', { count: 5 }, 'NA1', { maxMatches: 5 });
new DataDragon('16.1.1').getItems();
RIOT_ENDPOINTS.forEach(endpoint => { const name: string = endpoint.name; return name; });
const error = new RiotAPIError('Error');
const status: number | undefined = error.status;
void [matches, score, provider, codes, updated, status];

// @ts-expect-error Unsupported host/region cannot bypass the typed API.
riot.getMatch('id', { region: 'evil.example' });
// @ts-expect-error Invalid tournament team size.
riot.createTournamentCodes({ ...body, teamSize: 6 }, 1);
// @ts-expect-error Only catalog IDs are accepted.
riot.callEndpoint('unrecognized');
// @ts-expect-error Credentials are private.
riot.apiKey;

riot.getMatch('id').then(match => {
    const id: string = match.metadata.matchId;
    const champion: string = match.info.participants[0].championName;
    // @ts-expect-error Unknown response fields are rejected.
    match.info.nonexistent;
    return [id, champion];
});
riot.getMatchById('id').then(match => { const id: string = match.metadata.matchId; return id; });
riot.callEndpoint('summoner-v4.getByPUUID', { encryptedPUUID: 'puuid' }).then(s => {
    const level: number = s.summonerLevel;
    // @ts-expect-error Summoner responses do not have match metadata.
    s.metadata;
    return level;
});
riot.getTopChampionMasteriesByPuuid('puuid', { query: { count: 3 } });
riot.getLeagueEntries('queue', 'tier', 'I', { query: { page: 2 } });
// @ts-expect-error Query values have endpoint-specific types.
riot.getMatchIdsByPuuid('puuid', { query: { count: '5' } });
// @ts-expect-error Unsupported query options are rejected.
riot.getMatchIdsByPuuid('puuid', { query: { page: 2 } });
// @ts-expect-error Queryless endpoints reject filters.
riot.getMatch('id', { query: { count: 5 } });
// @ts-expect-error Generic dispatcher also checks query options.
riot.callEndpoint('match-v5.getMatch', { matchId: 'id' }, { query: { page: 1 } });
// @ts-expect-error Only supported match types are allowed.
riot.iterateMatchIds('puuid', { query: { type: 'invalid' } });
const stream: AsyncGenerator<import('../dist').MatchDTO> = riot.iterateMatches('puuid', {
    pageSize: 50, maxMatches: 100, signal: AbortSignal.timeout(1000), query: { queue: 420 },
});
new RiotAPI({ apiKey: 'key', cache: { ttlMs: 1000, maxEntries: 20 }, deduplicate: true }).clearCache();
new DataDragon().getChampions().then(champions => { const attack: number = champions.data.Aatrox.stats.attackdamage; return attack; });
void stream;
new DataDragon().getChampion('Ahri').then(result => {
    const lore: string = result.data.Ahri.lore;
    const cooldown: number = result.data.Ahri.spells[0].cooldown[0];
    // @ts-expect-error Champion details have no summary version field.
    result.data.Ahri.version;
    return [lore, cooldown];
});
new DataDragon().getRunes().then(paths => { const id: number = paths[0].slots[0].runes[0].id; return id; });
new DataDragon().getAssetUrl('champion', 'Ahri.png', { mode: 'classic' });
// @ts-expect-error Asset groups are restricted.
new DataDragon().getAssetUrl('unknown', 'Ahri.png');
new RiotAPI({ apiKey: 'key', onEvent: event => {
    if (event.type === 'request:retry') { const delay: number = event.delayMs; void delay; }
    if (event.type === 'rate-limit:update') { const count: number = event.limits[0].count; void count; }
    // @ts-expect-error Telemetry omits request configuration.
    event.config;
} }).getRateLimitState();

import { MemoryCacheAdapter, validateResponse, ResponseValidationError } from '../dist';
import type { CacheAdapter, MatchImportCheckpoint, MatchDTO, ResponseValidationIssue } from '../dist';
import { createMockRiotAPI, createMatchFixture } from '@timmsy/riftjs/testing';
const shared: CacheAdapter = new MemoryCacheAdapter(500);
new RiotAPI({ apiKey: 'key', cache: { adapter: shared, namespace: 'app' }, validateResponses: true });
const mock = createMockRiotAPI({
    'match-v5.getMatchIdsByPUUID': request => { const count: number | undefined = request.query.count; void count; return ['id']; },
    'match-v5.getMatch': request => createMatchFixture({ metadata: { matchId: request.params.matchId } }),
});
const checkpoint: Promise<MatchImportCheckpoint> = mock.importMatches('player', {
    concurrency: 2,
    onMatch: async (match, id) => { const typedMatch: MatchDTO = match; void [typedMatch, id]; },
    onCheckpoint: async snapshot => { const json: string = JSON.stringify(snapshot); void json; },
});
const unknownResponse: unknown = {};
validateResponse('match-v5.getMatch', unknownResponse);
const validatedMatch: MatchDTO = unknownResponse;
const issue: ResponseValidationIssue | undefined = new ResponseValidationError('endpoint', []).issues[0];
new DataDragon(null, 'en_US', { cache: { adapter: shared }, timeoutMs: 1000, validateResponses: true }).getLanguages({ signal: AbortSignal.timeout(1000), cache: false });
void [checkpoint, validatedMatch, issue];
// @ts-expect-error Fixture handlers must match the endpoint response.
createMockRiotAPI({ 'match-v5.getMatch': ['wrong'] });
// @ts-expect-error Mock queries retain endpoint-specific types.
createMockRiotAPI({ 'match-v5.getMatchIdsByPUUID': request => { const wrong: string = request.query.count; return [wrong]; } });

import { RedisCacheAdapter, RedisRateLimiter, resolveDataDragonVersion } from '../dist';
import type { RedisCommand, DistributedRateLimiter, MatchImportProgress } from '../dist';
const redisCommand: RedisCommand = async args => { const command: string = args[0]; void command; return null; };
const distributed: DistributedRateLimiter = new RedisRateLimiter(redisCommand);
new RiotAPI({ apiKey: 'key', distributedRateLimiter: distributed, maxQueueSize: 20, cache: { adapter: new RedisCacheAdapter(redisCommand) } }).getMatch('id', { priority: 5 });
const pinnedDragon: Promise<DataDragon> = new DataDragon().forMatch(createMatchFixture(), { priority: 2 });
const patchVersion: string = resolveDataDragonVersion('16.24.123.456', ['16.24.1']);
mock.importMatches('player', { priority: -1, onMatch() {}, onProgress: event => {
    const progress: Readonly<MatchImportProgress> = event;
    const total: number = progress.totalSaved;
    // @ts-expect-error Progress snapshots are read-only.
    progress.saved = total;
} });
void [pinnedDragon, patchVersion];

import { getRiotErrorKind, isRiotAPIError, isNotFoundError, isRateLimitError, isAuthenticationError, isRetryableError, syncMatches } from '../dist';
import type { MatchSyncCheckpoint, ChampionSummary, ItemSummary, Rune, RunePath, SummonerSpell, RiotErrorKind } from '../dist';
const caught: unknown = new Error('example');
const kind: RiotErrorKind = getRiotErrorKind(caught);
if (isRiotAPIError(caught)) { const code: string | undefined = caught.code; void code; }
if (isNotFoundError(caught)) { const status: 404 = caught.status; void status; }
if (isRateLimitError(caught)) { const status: 429 = caught.status; void status; }
if (isAuthenticationError(caught)) { const status: 401 | 403 = caught.status; void status; }
if (isRetryableError(caught)) { const status: 429 | 500 | 502 | 503 | 504 = caught.status; void status; }
const sync: Promise<MatchSyncCheckpoint> = mock.syncMatches('player', {
    query: { startTime: 100, queue: 420 }, overlapSeconds: 300, endTime: 200,
    onMatch: async (match, id) => { const typed: MatchDTO = match; void [typed, id]; },
    onCheckpoint: cp => { const watermark: number | null = cp.syncedThrough; void watermark; },
});
syncMatches(mock, 'player', { region: 'EUROPE', onMatch() {} });
const dragon = new DataDragon('16.1.1');
const champion: Promise<ChampionSummary | undefined> = dragon.findChampion(266, { mode: 'classic', priority: 2 });
const item: Promise<ItemSummary | undefined> = dragon.findItem('1001');
const spell: Promise<SummonerSpell | undefined> = dragon.findSummonerSpell(4);
const rune: Promise<Rune | undefined> = dragon.findRune(8005);
const runePath: Promise<RunePath | undefined> = dragon.findRunePath(8000);
// @ts-expect-error Sync owns pagination and the pinned window end.
mock.syncMatches('player', { query: { endTime: 123 }, onMatch() {} });
// @ts-expect-error IDs must be numbers or numeric strings.
dragon.findItem({ id: 1001 });
void [kind, sync, champion, item, spell, rune, runePath];
