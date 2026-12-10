# RiftJS

A server-side Node.js wrapper for every operation currently listed in Riot's League of Legends API reference: 53 operations across 14 API families, including Tournament V5, Tournament Stub V5, Riot Sign On (RSO), and the shared Account V1 API. Includes typed Data Dragon static data and assets, request diagnostics, ES module and CommonJS entry points, typed responses and query options, lazy match-history iterators, and optional request caching. Requires Node.js 22 or newer.

Coverage is checked against the [official reference](https://developer.riotgames.com/apis). See the [complete endpoint reference](docs/ENDPOINTS.md) for method signatures, routing, and authentication. Endpoint availability depends on your Riot application permissions; a wrapper cannot grant access to restricted APIs.

For Node.js, Next.js, Nuxt, and browser apps with a Node backend, see the [integration guide](docs/INTEGRATIONS.md) and runnable framework examples.

## Install and start

```bash
npm install @timmsy/riftjs
```

Keep credentials on your server. Set `RIOT_API_KEY` and optionally `REGION` in your environment or `.env` (default region: `EUW1`), or pass them to the constructor. Never bundle a Riot key or access token into a browser application or commit `.env` files.

```js
const { RiotAPI, DataDragon } = require('@timmsy/riftjs');

async function main() {
  const riot = new RiotAPI({ region: 'EUW1' });
  const account = await riot.getAccountByRiotId('PlayerName#EUW');
  const puuid = String(account.puuid);
  const summoner = await riot.getSummonerByPuuid(puuid);
  const ids = await riot.getMatchIdsByPuuid(puuid, { query: { count: 5 } });
  const match = ids.length ? await riot.getMatch(ids[0]) : null;
  console.log(summoner.summonerLevel, match);
  const champions = await new DataDragon().getChampions();
  console.log(Object.keys(champions.data || {}).length);
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
```

ES module JavaScript and TypeScript use the same API: `import { RiotAPI, DataDragon, RiotAPIError } from '@timmsy/riftjs'`.

## Help coding agents use RiftJS

After installing RiftJS, run this from your application's root:

```bash
npx --no-install riftjs-agent-init
```

This appends RiftJS guidance to your project's `AGENTS.md`, encouraging coding agents to use the SDK's existing features when they fit the task. It preserves existing instructions and skips a section already added. Review and commit the file, then start a new agent session.

Use `--print` to preview without writing, or `--file CLAUDE.md` to target another agent's instruction file. Agents must support and read the chosen file; installation alone does not enable discovery. The bundled [agent guide](docs/AI_AGENTS.md) maps use cases to APIs, including match imports and sync, Data Dragon, caching, distributed rate limiting, and offline testing.

## Browse the built-in API docs

After installing the package, open its bundled documentation:

```bash
npx --no-install riftjs-docs
```

This starts a local server and opens your browser. The docs work offline, require no API key, and include searchable signatures for every endpoint, constructor, convenience method, and public type, alongside the endpoint and framework guides. Press Ctrl+C to stop the server.

Use `npx --no-install riftjs-docs --no-open --port 8080` to choose a port and open the printed URL yourself. You can also open `node_modules/@timmsy/riftjs/dist/docs/index.html` directly without a server. In a source checkout, run `npm run docs`; `npm run docs:build` regenerates the HTML alone.

## Configuration and rate limits

```ts
const riot = new RiotAPI({
  apiKey: process.env.RIOT_API_KEY,
  region: 'NA1',
  timeoutMs: 10_000,
  maxRetries: 2,
  maxRateLimitWaitMs: 180_000,
  rateLimits: [
    { limit: 20, intervalMs: 1_000 },
    { limit: 100, intervalMs: 120_000 },
  ],
});
```

Those are the transport defaults. Set `loadEnv: false` when your framework manages environment loading; explicit configuration and environment fallbacks still work. Local caps supplement Riot's application and method limit/count headers. `rateLimits: []` disables only local caps; Riot's response limits and 429 cooldowns still apply. Choose caps appropriate for your approved key. Requests serialize per host, reserve slots before sending, and honor `Retry-After` (seconds or HTTP date), including when retries are exhausted. Service or unknown throttles conservatively pause the host.

Only GET requests retry, on 429 or 500/502/503/504, up to `maxRetries` (0–10). Other failures, including authentication and timeouts, fail immediately. Tournament POST/PUT requests never retry automatically, avoiding duplicate providers, tournaments, or codes. `timeoutMs` bounds each HTTP attempt; `maxRateLimitWaitMs` bounds the allowed rate/retry waiting period after acquiring the host queue, not total time spent queued. Use an `AbortSignal` for an overall deadline.

Reuse one `RiotAPI` instance per credential and process. Limit state is in memory and is not shared between instances or processes. Multiple workers sharing a key need an external coordinator; Riot's headers and retries do not replace a distributed limiter. Local caps apply per host to both API-key and bearer requests on that instance.

```ts
await riot.getMatch('NA1_1234567890', {
  region: 'AMERICAS', signal: AbortSignal.timeout(30_000),
});
```

### Request diagnostics

```ts
const riot = new RiotAPI({
  apiKey: process.env.RIOT_API_KEY,
  onEvent(event) {
    if (event.type === 'request:end') {
      console.log(event.endpoint, event.status, event.durationMs);
    }
    if (event.type === 'request:retry') {
      console.log(event.attempt, event.delayMs);
    }
  },
});
const limits = riot.getRateLimitState(); // Detached per-host counter snapshot
```

`onEvent` receives typed lifecycle, queue, attempt, retry, rate-limit wait/update, cache-hit, and deduplication events. Every logical request has a client-local `requestId` and a start followed by completion or error, including cache hits and shared subscribers. Network events belong to the initial request when work is shared. `request:queued` measures time until acquiring the host queue; completion durations include queueing and waiting. Timestamps and rate-limit reset times are epoch milliseconds. Events contain host, catalog endpoint ID, and method, without URLs, player identifiers, credentials, headers, or payloads. Hooks run synchronously when emitted; returned promises are not awaited and hook failures do not affect requests. Keep callbacks fast.

`getRateLimitState()` exposes learned application/method windows and configured local caps after a host has been used: host, scope, limit, interval, count, and reset time. Expired windows report zero usage; 429 cooldowns are surfaced through wait/retry events rather than this counter snapshot. Riot and Data Dragon clients expose the same event format; Data Dragon endpoint IDs start with `datadragon.`. Rate counter snapshots are available on Riot clients.

Credentials live in JavaScript private fields and are sent only in authentication headers to allowlisted HTTPS Riot hosts. Redirects are disabled, requests have finite timeouts and size caps, path parameters are encoded, and credentials in query parameters are rejected. Errors omit raw Axios config, request/response objects, and upstream messages that could expose credentials.

## Routes and endpoint options

New endpoint methods accept path arguments followed by `EndpointOptions`:

```ts
await riot.getLeagueEntries('RANKED_SOLO_5x5', 'DIAMOND', 'I', {
  region: 'EUW1', query: { page: 2 },
});
await riot.getTopChampionMasteriesByPuuid(puuid, { query: { count: 3 } });
```

`EndpointOptions<Query>` contains `region`, `query`, `signal`, and `cache`. Named methods infer the query fields and values supported by their endpoint; unknown query fields are rejected by TypeScript. Match-ID pagination validates `start >= 0` and `count` from 0 to 100.

Platform routes: `BR1`, `EUN1`, `EUW1`, `JP1`, `KR`, `LA1`, `LA2`, `ME1`, `NA1`, `OC1`, `TR1`, `RU`, `SG2`, `TW2`, `VN2`. `PH2` and `TH2` remain compatibility aliases for `SG2` following Riot's server merge. `ME1` uses Europe for regional calls. Regional operations also accept `AMERICAS`, `EUROPE`, `ASIA`, and `SEA`. Account V1 uses Americas, Europe, or Asia; SEA platform selections route account calls to Asia. Tournament APIs always use Americas, with the game server selected by the provider body's tournament region.

`RIOT_ENDPOINTS` is a frozen catalog of IDs, names, paths, methods, routes, and RSO flags. The restricted generic dispatcher supports every catalog operation without accepting arbitrary URLs:

```ts
const match = await riot.callEndpoint('match-v5.getMatch', {
  matchId: 'NA1_1234567890',
}, { region: 'AMERICAS' });
```

Named methods, convenience methods, and the dispatcher return nested DTOs inferred from the endpoint. Data Dragon responses are typed too. Import `MatchDTO`, `AccountDTO`, `SummonerDTO`, or the family-prefixed DTOs when annotating your own functions. `RiotEndpointResponses` and `RiotEndpointQueries` map catalog IDs to response and query types.

Types follow Riot's reference checked on 2026-12-10. Fields that vary by game mode or patch, including most participant statistics and timeline event details, are optional. Runtime validation is opt-in with `validateResponses: true`. Explicit `callEndpoint<MyResponse>(...)` arguments remain supported as caller assertions.

## Stream match history

```ts
for await (const match of riot.iterateMatches(puuid, {
  region: 'EUROPE',
  query: { queue: 420, startTime: 1_700_000_000 },
  pageSize: 50,
  maxMatches: 200,
  signal: AbortSignal.timeout(60_000),
})) {
  console.log(match.metadata.matchId, match.info.gameDuration);
  // break stops further requests.
}
```

`iterateMatchIds` yields IDs; `iterateMatches` fetches each full match sequentially as you consume it. Both fetch pages lazily, skip duplicate IDs, and stop on an empty, short, or entirely repeated page. `pageSize` is 1–100 (default `query.count` or 100); `maxMatches` limits the total yielded, with no limit by default. `query.start` selects the starting offset. `delayMs` optionally pauses between pages; normal transport rate limits apply to every request. An abort signal cancels page fetches, detail fetches, and page delays. The iterator remembers IDs already yielded for deduplication.

## Optional caching and request deduplication

```ts
const riot = new RiotAPI({
  region: 'EUW1',
  cache: { ttlMs: 30_000, maxEntries: 1_000 },
  deduplicate: true,
});
const [first, second] = await Promise.all([
  riot.getMatch('EUW1_1234567890'),
  riot.getMatch('EUW1_1234567890'),
]); // One request, independently mutable response objects.
await riot.getMatch('EUW1_1234567890', { cache: false });
riot.clearCache();
```

Both options default to disabled and work independently. `cache: true` uses the defaults shown above. Successful HTTP 200 GET responses are cached by URL, query, and authentication mode. The default memory adapter provides expiry and least-recently-used eviction. Errors and mutations are never cached. `deduplicate: true` shares concurrent identical GET requests, including retries and rate-limit waits. Cancelling one caller leaves the other subscribers running; cancelling all subscribers aborts the underlying request.

Named and convenience Riot methods share a transport. Each Data Dragon client has a separate transport with the same request controls. `cache: false` skips cache reads and writes for that request and shares only with other bypass requests when deduplication is enabled. It does not enable caching on a client configured without it. `clearCache()` removes stored responses; in-flight requests may subsequently repopulate it. Storage defaults to client-local memory. Supply a shared adapter to reuse responses across clients or processes; request deduplication and rate-limit queues remain local to each client.

## Tournaments

Use stub endpoints to develop the integration. Real Tournament V5 requires Riot to approve your tournament application; stub codes cannot launch actual games. See [Riot's tournament documentation](https://developer.riotgames.com/docs/lol#tournament-api).

```ts
const providerId = await riot.registerTournamentStubProvider({
  region: 'EUW', url: 'https://your-app.example/riot/callback',
});
const tournamentId = await riot.registerTournamentStub({
  providerId, name: 'Development Cup',
});
const codes = await riot.createTournamentStubCodes({
  teamSize: 5, mapType: 'SUMMONERS_RIFT',
  pickType: 'TOURNAMENT_DRAFT', spectatorType: 'ALL',
  metadata: 'your-internal-match-id',
}, tournamentId, 1);
const lobby = await riot.getTournamentStubLobbyEvents(codes[0]);
```

For production use `registerTournamentProvider`, `registerTournament`, `createTournamentCodes`, `getTournamentCode`, `updateTournamentCode`, `getTournamentGames`, and `getTournamentLobbyEvents`. Code creation takes `(body, tournamentId, count?, options?)`; pass `undefined` for count if supplying only options. Count is 1–1000, team size 1–5. `allowedParticipants` uses encrypted PUUIDs. Provider callbacks must use HTTP(S) on the default port, without URL credentials. This package registers callback URLs; your application must implement and secure its callback receiver.

## Riot Sign On

RSO endpoints use an OAuth access token from your approved integration. Token acquisition, refresh, and user consent belong to your application. See [Riot's RSO documentation](https://developer.riotgames.com/docs/lol#rso-integration).

```ts
const signedIn = new RiotAPI({ accessToken: userAccessToken, region: 'EUW1' });
const account = await signedIn.getAccountMe();
const summoner = await signedIn.getSummonerMe();
const matches = await signedIn.getRsoMatchIds({ query: { count: 5 } });
```

RSO requests send only the bearer token. Ordinary endpoints require `apiKey`; a token-only client fails before sending ordinary calls. Create a new instance when replacing an access token.

## Existing convenience methods

The v3 convenience signatures remain available alongside the complete endpoint methods:

| Method | Arguments | Result |
| --- | --- | --- |
| `getAccountByRiotId` | `riotId, tagLine?, region?` | Account; accepts `Name#Tag` or separate name/tag |
| `getSummonerByPuuid` | `puuid, region?` | Summoner |
| `getRankEntriesByPuuid` | `puuid, region?` | Rank entries |
| `getRankByPuuid` | `puuid, region?` | `{ solo, flex, entries }`; win rate percentage on solo/flex |
| `getMatchlistByPuuid` | `puuid, filters?, region?` | Match IDs |
| `getMatchById` | `matchId, region?` | Match |
| `getMatchTimelineById` | `matchId, region?` | Timeline |
| `getMatchlistByPuuidAll` | `puuid, filters?, region?, pacing?` | Paged match IDs |
| `getMatchesWithDetailsByPuuid` | `puuid, filters?, region?, pacing?` | `{ matchIds, matches }` |

Filters: `startTime`, `endTime` (epoch seconds), `queue`, `type`, `start`, `count`. Bulk ID pacing: `{ delayMs?, maxMatches? }`. Detail pacing: `{ pageDelayMs?, detailDelayMs?, maxMatches? }`. Delays default to 1250 ms, with the transport limiter also active. Use `maxMatches` to bound bulk work. Use new endpoint methods when you need `AbortSignal` or an explicit regional route.

## Resumable imports

```ts
// Load your last saved JSON checkpoint, or leave undefined for a new import.
const checkpoint = await loadCheckpoint();
await riot.importMatches(puuid, {
  checkpoint,
  pageSize: 100,
  maxMatches: 500, // per invocation; omit to import until history ends
  concurrency: 3,
  onMatch: async (match, matchId) => {
    await database.upsertMatch(matchId, match);
  },
  onCheckpoint: async snapshot => {
    await saveCheckpoint(snapshot);
  },
});
```

The checkpoint is JSON-serializable and records the player, region, filters, pending IDs, next page offset, and total acknowledged matches. A new import pins `endTime` to the current second unless supplied; keep the checkpoint to resume that time window. Start a new import for newer matches. Save each checkpoint atomically and keep only one importer active for a checkpoint. Checkpoints contain player identifiers, so store them privately.

The importer saves page IDs before fetching details, waits for `onMatch` to persist each match, then saves its acknowledgement. Callbacks serialize in fetch-completion order. Fetch concurrency is bounded from 1 to 20 and still respects the transport's per-host queue. Failed fetches or callbacks stop new work, wait for active workers, and reject. Resume with the last successfully saved checkpoint. A crash or checkpoint failure after storing a match can replay that match: `onMatch` must be idempotent by match ID. This is at-least-once delivery, with no transaction spanning your database and checkpoint storage. Pagination assumes the pinned history remains stable; source deletions or reordering can still shift offsets.

`query`, `region`, `signal`, `cache`, `priority`, and `delayMs` are supported. Resumed filters, region, and page size must match the checkpoint; omit them to reuse the saved settings. `maxMatches` limits this invocation. The returned checkpoint has `done: true` only after the source is exhausted and all pending IDs are acknowledged.

Add `onProgress(event)` to observe `started`, `page`, `fetched`, `saved`, `completed`, and `error` phases. `fetched` counts successful detail fetches in this invocation; `saved` counts matches whose persistence and checkpoint callbacks both succeeded. `totalSaved` includes resumed acknowledgements. Each immutable event also includes `pending`, `elapsedMs`, and `done`. `completed` means this invocation finished, including a `maxMatches` stop; check `done` for exhausted history. Progress callbacks run synchronously but returned promises are not awaited, and callback failures are ignored. Keep them fast; use `onMatch` and `onCheckpoint` for durable work.

## Optional response validation

```ts
import { RiotAPI, validateResponse, ResponseValidationError } from '@timmsy/riftjs';

const checked = new RiotAPI({ apiKey, validateResponses: true });
try {
  await checked.getMatch('EUW1_123');
} catch (error) {
  if (error instanceof ResponseValidationError) {
    console.error(error.endpoint, error.issues); // paths and expected types, no payload values
  }
}
validateResponse('match-v5.getMatch', untrustedMatch); // narrows unknown in TypeScript
```

Validation follows the SDK's response types for all catalog operations and Data Dragon JSON methods. Schemas regenerate from those types during builds. Required fields, nested arrays, map values, primitive types, and finite numbers are checked; optional and unknown fields are allowed. Opaque fields typed as `unknown` are unconstrained. Empty HTTP bodies are accepted for void responses. This validates structural compatibility, not game rules or every possible Riot field. Errors use `RESPONSE_VALIDATION`, include at most 20 issues, and never include response values or dictionary keys. Invalid network responses are rejected before caching; shared cache hits are also validated when enabled. Validation is off by default and is independent of caller-supplied dispatcher type assertions.

## Shared cache adapters

```ts
import { MemoryCacheAdapter, RiotAPI } from '@timmsy/riftjs';

const adapter = new MemoryCacheAdapter(2_000);
const cache = { adapter, namespace: 'match-imports', ttlMs: 60_000 };
const first = new RiotAPI({ apiKey, cache });
const second = new RiotAPI({ apiKey, cache });
await first.getMatch('EUW1_123');
await second.getMatch('EUW1_123'); // shared cached response
await first.clearCache(); // clears this service/credential/namespace partition
```

Implement `CacheAdapter` to connect Redis or another store. `get(key)` returns the payload or `undefined` for a miss; `null` is a cached value. `set(key, value, ttlMs)` must store the payload with the supplied expiry. `clear(namespace)` must remove only keys beginning with that exact namespace prefix. All three methods may be asynchronous. Await `clearCache()` for asynchronous adapters. Adapter failures reject with a sanitized `CACHE_ADAPTER_ERROR`; reads can be cancelled without waiting for the adapter. Cancellation does not undo an adapter operation already in progress.

Keys use SHA-256 hashes scoped by service, API key, access token, and optional namespace, followed by a hash of authentication mode and canonical URL/query. They contain no raw credentials or identifiers. Clients must use the same credentials and namespace to share entries. Payloads still contain private data: secure the backing store and implement scoped clearing without a global flush. The default `MemoryCacheAdapter` clones values and manages its own capacity; custom adapters manage serialization, expiry, and capacity themselves. `maxEntries` configures only the default memory adapter. Shared storage does not coordinate request deduplication or rate limits between clients, and an entry uses the expiry chosen by its writer.

## Distributed rate limiting and Redis

```ts
import { RiotAPI, RedisCacheAdapter, RedisRateLimiter } from '@timmsy/riftjs';

// Connect your node-redis client first. RiftJS does not open or close the connection.
const command = (args: string[]) => redis.sendCommand(args);
const riot = new RiotAPI({
  apiKey,
  distributedRateLimiter: new RedisRateLimiter(command),
  cache: { adapter: new RedisCacheAdapter(command), ttlMs: 60_000 },
  maxQueueSize: 100,
});
await riot.getMatch('EUW1_123', { priority: 10 });
```

Both adapters accept a command function, so no Redis library is bundled. For ioredis use `([name, ...args]: string[]) => redis.call(name, ...args)`. The optional second argument `{ prefix: 'myapp:rate:' }` or `{ prefix: 'myapp:cache:' }` partitions storage; prefixes permit letters, digits, colons, underscores, and hyphens. All participating workers must share the limiter prefix, Redis database, credentials, and configured rate windows. Keep cache and rate prefixes distinct. Cache namespaces do not split rate budgets. API-key requests share a credential/host budget regardless of unused RSO tokens; RSO requests use a separate token/host budget.

`RedisRateLimiter` atomically reserves configured and learned application/method windows with a single-key Lua script and Redis's clock. It also shares 429 method/application cooldowns, including when retries are exhausted. Other methods remain eligible during a method cooldown. The existing local limiter still applies; the shared limiter adds coordination between clients and processes. Every network attempt, including retries and mutations, needs a reservation. Cache hits and deduplicated subscribers consume none. Cancellation cannot undo a reservation already made.

Limits learned from Riot headers are shared with workers that have not seen those headers. Idle state expires, so header-derived limits must be learned again after idle expiry. Configure your actual application limits on every worker; the default is 20 requests/second and 100/120 seconds. Fixed windows and conservative header counts can wait longer than necessary. Coordination covers participating clients only: outside traffic, missing state after eviction/failover, and changing Riot limits can still cause 429s. Use a non-evicting store for limiter state and configure Redis connection timeouts. Redis failures stop requests with sanitized `RATE_LIMIT_ADAPTER_ERROR` errors. `getRateLimitState()` remains a local snapshot.

The Redis cache stores JSON responses with millisecond expiry. `clearCache()` uses incremental `SCAN` and scoped `DEL`, and supports a standalone Redis database; clearing Redis Cluster requires a custom cache adapter. Clearing is not an atomic snapshot, and active writers may repopulate entries. Cache failures use `CACHE_ADAPTER_ERROR`. Rate limiting uses one key per credential/host and supports cluster routing through your command function. The connection and Redis ACLs must permit the commands used by each adapter.

Implement `DistributedRateLimiter` for other stores: `acquire(request)` must atomically reserve all applicable windows and return `0`, or reserve nothing and return a positive delay in milliseconds. `observe(request)` merges conservative counts and optional cooldowns. Request keys are opaque credential/host hashes; method scopes contain path templates, with no player identifiers. Shared counts must never be overwritten by a lower per-process count.

## Request priorities and queue bounds

`maxQueueSize` limits waiting requests per host, excluding the active request; the default is unlimited. Set it to `0` to reject whenever that host is busy. A full queue rejects immediately with `QUEUE_FULL`. Queued cancellation releases its slot immediately. Cache hits bypass the queue, and deduplicated GET subscribers share their original request's slot and priority.

New endpoint methods, iterators, imports, and Data Dragon request options accept an integer `priority`, default `0`. Higher values run first, with FIFO order for equal values. Priority affects waiting work; it does not interrupt an active request, retry, or rate-limit wait. Sustained high-priority traffic can delay low-priority work. Data Dragon also accepts `maxQueueSize` in its constructor options.

## Offline testing utilities

```ts
import { createMockRiotAPI, createMatchFixture } from '@timmsy/riftjs/testing';

const mock = createMockRiotAPI({
  'match-v5.getMatchIdsByPUUID': ({ query }) =>
    query.start === 0 ? ['EUW1_123'] : [],
  'match-v5.getMatch': ({ params }) =>
    createMatchFixture({ metadata: { matchId: params.matchId } }),
}, { region: 'EUW1', validateResponses: true });

for await (const match of mock.iterateMatches('test-player')) {
  console.log(match.metadata.matchId);
}
console.log(mock.calls); // endpoint, decoded params, query, body, host, signal
mock.resetCalls();
```

Mocks use the real endpoint routing and argument validation, iterators, and import helpers. Handlers are typed per endpoint, accept static responses or synchronous/asynchronous functions, and support abort signals. Missing handlers throw; there is no network fallback or API key requirement. `setHandler(endpoint, handler)` changes a response between calls. Call records and returned fixtures are detached copies. `createAccountFixture`, `createSummonerFixture`, and `createMatchFixture` provide minimal typed structural fixtures; match participant/team arrays start empty. Mocks do not simulate caching, deduplication, retries, or rate-limit scheduling. Use an HTTP test adapter when testing those transport behaviors. Both ESM and CommonJS support the testing subpath.

## Patch-aware Data Dragon

```ts
import { DataDragon, resolveDataDragonVersion } from '@timmsy/riftjs';

const dragon = new DataDragon(null, 'en_US', { cache: true });
const version = await dragon.getVersionForGame(match.info.gameVersion);
const historical = await dragon.forMatch(match);
const items = await historical.getItems();
// Pure resolution when you already have the published versions:
resolveDataDragonVersion('16.24.123.456', ['16.24.2', '16.24.10']); // '16.24.10'
```

These helpers match the game's numeric major/minor patch and select its highest published Data Dragon build. They reject unavailable patches instead of silently choosing a different patch. Data Dragon builds can differ from client builds or arrive later; use `match.info.gameVersion`, rather than a marketing patch label. See [Riot's Data Dragon guidance](https://developer.riotgames.com/docs/lol#data-dragon). `getVersionForGame` and `forMatch` accept discovery request options, including cancellation, cache bypass, and priority. `forMatch` returns a new pinned client with the current locale and constructor transport options; the original client's version stays unchanged. The child has its own queue, in-flight deduplication, and default memory cache; an explicitly supplied cache adapter remains shared. Discovery options apply only to discovery; pass request options separately for later content calls.

## Incremental match sync

Use `syncMatches()` for repeated updates after an initial import. Each invocation pins an `endTime` in epoch seconds, resumes any unfinished window first, and advances `syncedThrough` only after that window is fully acknowledged. Subsequent windows start at the previous watermark minus `overlapSeconds` (default 300), respecting the original `query.startTime` floor.

```ts
let checkpoint = await loadSyncCheckpoint(); // MatchSyncCheckpoint | undefined
checkpoint = await riot.syncMatches(puuid, {
  checkpoint,
  // Set query and overlapSeconds on the first invocation; omit them when resuming.
  ...(checkpoint ? {} : { query: { startTime: initialTimestamp }, overlapSeconds: 300 }),
  concurrency: 3,
  onMatch: async (match, id) => { await database.upsertMatch(id, match); },
  onCheckpoint: async next => { await saveSyncCheckpointAtomically(next); },
});
```

Checkpoint IDs suppress repeated `onMatch` calls for overlap between adjacent completed windows and for acknowledged work in the active window. Overlap details are still fetched through the import pipeline. Late arrivals are picked up when they appear inside the overlap; this does not guarantee discovery of older delayed matches. Increase the overlap or perform a historical reconciliation when needed. Checkpoints retain IDs from the previous completed window and the current active window, so storage grows with the number of matches in those windows.

`query` accepts `startTime`, `queue`, and `type`; sync owns pagination and `endTime`. The first invocation imports from `startTime` (or all available history if omitted). `endTime` defaults to now for a new window and cannot move backward. On resume, omit it to retain the pinned upper bound. Identity, filters, and overlap must match the checkpoint. `maxMatches` bounds acknowledged IDs for this invocation, including overlap duplicates; `active` remains present after a partial run. The returned state has no `active` window after completion. Request options, pacing, page size, and bounded concurrency follow `importMatches()`; sync uses its own checkpoint callback and does not expose import progress events.

Persist snapshots atomically and allow only one active worker per sync checkpoint. Match persistence is at least once: if a match is stored but its checkpoint fails, it can be delivered again. Use an idempotent upsert. A failure never advances the completed watermark; a failed final checkpoint can be retried without reprocessing acknowledged details. Checkpoints contain private player identifiers and are detached copies safe for JSON storage. Import checkpoints and sync checkpoints are separate formats.

## Data Dragon ID lookups

Use numeric IDs from match participants to resolve typed static data. Each helper returns `undefined` when that ID is absent from the selected patch; invalid IDs throw before making a request. Numeric strings are accepted. Champion and summoner spell IDs are matched against Data Dragon's numeric `key`, while rune lookups search the nested rune slots.

```ts
const dragon = await new DataDragon(null, 'en_US', { cache: true }).forMatch(match);
const champion = await dragon.findChampion(participant.championId);
const item = await dragon.findItem(participant.item0); // Empty slot 0 returns undefined.
const spell = await dragon.findSummonerSpell(participant.summoner1Id);
const rune = await dragon.findRune(8005);
const path = await dragon.findRunePath(8000);
```

Lookups use the client's current version and locale, including clients created with `forMatch()`. They accept cancellation, cache bypass, and priority options; `findChampion()` also supports `mode`. Collection requests use the existing cache and deduplication controls. Enable caching for repeated lookups. `findChampion()` returns the champion summary; use `getChampion(summary.id)` for full details. Rune paths and individual runes have separate helpers and return types.

## Typed error helpers

```ts
import { getRiotErrorKind, isNotFoundError, isRateLimitError } from '@timmsy/riftjs';

try {
  await riot.getMatch(matchId);
} catch (error: unknown) {
  if (isNotFoundError(error)) {
    // error is RiotHTTPError<404>
  } else if (isRateLimitError(error)) {
    console.log(error.retryAfterMs); // error is RiotHTTPError<429>
  } else {
    console.log(getRiotErrorKind(error));
    throw error;
  }
}
```

`isRiotAPIError()` narrows caught values to SDK errors. `isAuthenticationError()` matches 401/403, `isNotFoundError()` matches 404, `isRateLimitError()` matches 429, and `isUpstreamError()` matches 500–599. A 403 can also indicate an unsupported path or insufficient permissions; it does not prove a key has expired. Helpers inspect status/code, following [Riot's response guidance](https://developer.riotgames.com/docs/portal#response-codes), and do not parse upstream error messages. Plain objects and ordinary errors are not treated as SDK errors.

`getRiotErrorKind()` returns `authentication`, `not-found`, `rate-limit`, `upstream`, `canceled`, `timeout`, `request` (other 4xx), or `unknown`. Cancellation and timeout codes take precedence over HTTP status. `isRetryableError()` matches the transport's automatic GET retry statuses: 429, 500, 502, 503, and 504. It does not perform retries or establish that a write is safe to replay; timeouts and unknown errors return false. Preserve the existing bounded retries and `Retry-After` handling when adding application recovery.

## Data Dragon and errors

`new DataDragon(version?, locale?, options?)` defaults to the latest version and `en_US`. Pin a version such as `16.1.1` when reproducibility matters. Concurrent initial calls share version discovery. Changing the public `version` or `locale` affects subsequent requests. Inputs are validated; redirects are disabled. The third argument accepts `timeoutMs` (default 10 seconds), `maxRetries` (default 2, for 429 and retryable 5xx GETs), `maxRateLimitWaitMs`, `cache`, `deduplicate`, `validateResponses`, and `onEvent`. Caching defaults off; deduplication defaults on. Methods that make requests accept `{ signal, cache: false, priority }`; champion and asset methods also accept `mode`. Cancelling one subscriber leaves other subscribers running. Asset URL helpers use request options only when discovering the latest version; they do not download assets.

```ts
const dragon = new DataDragon();
const champions = await dragon.getChampions();
const ahri = await dragon.getChampion('Ahri');
const items = await dragon.getItems();
const spells = await dragon.getSummonerSpells();
const runes = await dragon.getRunes();
const icons = await dragon.getProfileIcons();
const maps = await dragon.getMaps();
const versions = await dragon.getVersions();
const languages = await dragon.getLanguages();
const realm = await dragon.getRealm('na');
const portrait = await dragon.getAssetUrl('champion', 'Ahri.png');
const runeIcon = dragon.getRuneIconUrl(runes[0].icon);
```

All content methods return their complete typed JSON payloads. `getChampions`, `getChampion`, and `getAssetUrl` accept `{ mode: 'classic' }` for mode-specific data or assets when available for that patch. Asset kinds are `champion`, `item`, `spell`, `passive`, `profileicon`, `map`, and `sprite`; filenames must be PNG/JPG names without directories. Rune icons use the unversioned path provided in rune data. URL helpers validate paths and construct URLs; they do not download images or verify asset availability. Version/language/realm discovery does not need the configured patch.

```ts
try {
  await riot.getMatch('NA1_1234567890');
} catch (error) {
  if (error instanceof RiotAPIError) {
    console.error(error.message, error.status, error.code, error.retryAfterMs);
  } else {
    throw error;
  }
}
```

`RiotAPIError` optionally provides `status`, `code`, `retryAfterMs`, and `rateLimitType`. Cancellation uses `ERR_CANCELED`; an excessive rate wait uses `RATE_LIMIT_WAIT`. Input validation can throw ordinary `Error`. Data Dragon requests use the same sanitized error class and cancellation codes.

## Maintenance and v4 migration

```bash
npm ci
npm test                 # Offline transport, coverage, routing, and security tests
npm run test:integrations # Packed-package Next.js/Nuxt production builds and HTTP routes
npm run check:coverage   # Read-only check against Riot's current public reference
npm run test:endpoints   # Optional live read-only smoke checks; needs network
npm audit
npm pack --dry-run
```

`check:coverage` compares the live reference with the endpoint catalog and a reviewed signature snapshot, including authentication, parameter types/requirements/enums, return types, and response model fields. It discovers added/removed families and retains successful comparisons if another reference fetch fails. `npm run check:coverage -- --format json --output endpoint-drift.json` produces a machine-readable report with source links and before/after values. Exit codes: 0 clean, 1 drift, 2 incomplete verification. This checks published documentation, not live authenticated response payloads.

Live Riot smoke checks require `RIOT_API_KEY` and `TEST_RIOT_ID`; `TEST_TAG_LINE` is optional. Data Dragon live checks run without a key. Tests never create tournaments. CI runs offline checks, framework integration builds, and packaging; a separate weekly workflow reports reference drift. Dependabot proposes dependency updates. These checks detect change; maintainers must review API changes and permissions before releasing. See [maintainer notes](MAINTAINER_NOTES.md).

v4 removes the public `apiKey` and raw client properties, uses sanitized `RiotAPIError`, adds default pacing and bounded retries to all Riot requests, requires Node.js 22+, and makes `npm test` offline. Existing convenience method signatures remain unchanged. Build output is generated for npm, not tracked in Git. See [CHANGELOG](CHANGELOG.md).

MIT License. See [LICENSE](LICENSE). RiftJS is an independent wrapper, not an official Riot Games SDK.

Real Redis integration checks run when both executable paths are provided:

```sh
RIFTJS_REDIS_SERVER=/usr/bin/redis-server RIFTJS_REDIS_CLI=/usr/bin/redis-cli npm test
```

The checks launch an isolated temporary Redis instance with persistence disabled and remove its files afterward. Without these variables, Redis integration tests are skipped; adapter failure checks and the rest of the offline suite still run. CI enables the Redis checks on Node.js 22 and 24.
