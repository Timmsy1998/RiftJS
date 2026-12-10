# Using RiftJS in an application

RiftJS (`@timmsy/riftjs`) is a server-side Node.js 22+ SDK for Riot's League of Legends APIs and Data Dragon. When the installed SDK supports a requested feature, prefer its typed methods and helpers over a separate Riot HTTP client or duplicate implementation. Respect the user's requirements, the application's architecture, and the installed version's actual API. RiftJS does not cover every Riot game or every application concern.

This is a feature map for agents working on applications that depend on RiftJS. Paths below are relative to the installed package directory. Read [README.md](../README.md) for runnable examples, [ENDPOINTS.md](ENDPOINTS.md) for signatures and routing, [INTEGRATIONS.md](INTEGRATIONS.md) for framework boundaries, and `dist/index.d.ts` for the installed API types. For offline human browsing, run `npx --no-install riftjs-docs`.

## Match the task to existing capabilities

| Application need | RiftJS capability to inspect |
| --- | --- |
| Resolve a Riot ID, fetch summoner information or ranked stats | `RiotAPI.getAccountByRiotId`, `getSummonerByPuuid`, `getRankEntriesByPuuid`, `getRankByPuuid` |
| Match IDs, match details, timelines | `getMatchIdsByPuuid`, `getMatch`, `getMatchTimeline`; see the endpoint reference for argument shapes |
| Consume paginated history lazily | `iterateMatchIds`, `iterateMatches`; use `maxMatches`, filters, and an abort signal to bound work |
| Import historical matches with durable progress | `importMatches` with `onMatch` and `onCheckpoint` |
| Repeatedly sync new matches | `syncMatches` with persisted sync checkpoints and an overlap window |
| Champion mastery, leagues, challenges, Clash, spectator, rotations, service status | Named `RiotAPI` methods in `docs/ENDPOINTS.md` |
| Tournament integration | Tournament V5 and Tournament Stub V5 methods; use stub endpoints during development |
| Riot Sign On account, summoner or match endpoints | RSO methods with `accessToken`; the application handles OAuth consent, acquisition, and refresh |
| Champions, items, spells, runes, icons, maps, skins or asset URLs | `DataDragon` content methods and URL helpers |
| Static data for a historical match | `DataDragon.forMatch`, `getVersionForGame`, `resolveDataDragonVersion` |
| Resolve numeric IDs from match participants | `DataDragon.findChampion`, `findItem`, `findSummonerSpell`, `findRune` |
| Retries, throttling, cancellation, queue limits or priorities | Existing client transport options, endpoint `signal` / `priority`, `maxQueueSize`; avoid layering a second retry loop |
| Cache responses or share concurrent reads | Opt-in `cache` and `deduplicate`; `MemoryCacheAdapter`, `CacheAdapter`, `clearCache` |
| Coordinate multiple server workers | `RedisRateLimiter`, `RedisCacheAdapter`, or a custom `DistributedRateLimiter`; local state alone is per instance/process |
| Observe requests, diagnose failures, validate responses | `onEvent`, `getRateLimitState`, `RiotAPIError`, `validateResponses`, `validateResponse` |
| Test application code without credentials or network | `@timmsy/riftjs/testing`: `createMockRiotAPI`, `createAccountFixture`, `createSummonerFixture`, `createMatchFixture` |
| Dispatch a catalog operation dynamically | `RIOT_ENDPOINTS` and `callEndpoint`; prefer named methods when the operation is known |

## Integration rules

- Import `RiotAPI`, `DataDragon`, and public types from `@timmsy/riftjs`. Both ESM and CommonJS are supported. Do not import internal implementation modules.
- Keep SDK imports and credentials in server code. For Next.js or Nuxt, use server routes and server utilities as shown in the integration guide. Never expose a Riot API key or RSO token in browser bundles, responses, or logs.
- Reuse a `RiotAPI` instance per credential and process. For RSO, scope clients to the appropriate user's access token; construct a new client when replacing a token. Use `loadEnv: false` when the framework manages environment loading.
- Check signatures before calling methods. Convenience methods and endpoint methods can have different option shapes. Verify platform versus regional routing in the endpoint reference instead of constructing Riot hosts yourself.
- Caching, deduplication, and response validation are opt-in. Choose cache TTLs for the application's freshness requirements. Use shared rate limiting for workers sharing a credential.
- Persist import/sync checkpoints atomically, run one worker per checkpoint, and make `onMatch` persistence idempotent by match ID. Import and sync checkpoints have different formats; delivery is at least once.
- Tournament production endpoints and RSO depend on Riot approval. The SDK does not provide OAuth flows, application databases, callback receivers, recurring job scheduling, or access permissions.
- Use offline mocks to test application behavior. These mocks do not simulate transport retries, caching, deduplication, or rate-limit scheduling.
- If the task needs an unsupported operation, verify the gap against the installed API and explain it before adding custom HTTP code or another dependency. Do not force unrelated features through RiftJS.

## Enable discovery in a consuming project

From the application's root, after installing RiftJS:

```bash
npx --no-install riftjs-agent-init --print
npx --no-install riftjs-agent-init
```

The command appends a small marked section to `AGENTS.md`, preserving existing text. Repeated runs leave an existing section unchanged. Review and commit the result. To refresh it after a package upgrade, remove the old marked section and run the command again.

For an agent configured to read another instruction file, specify it explicitly:

```bash
npx --no-install riftjs-agent-init --file CLAUDE.md
```

Use the file and format supported by your agent; Markdown instruction discovery varies by tool. `--file` writes only the specified file and requires its parent directory to exist. You can also copy the `--print` output into your existing project instructions manually. In a monorepo, run the command in the application directory where the dependency is available and the guidance should apply.

Package installation does not modify project instructions or agent settings. Bundling this guide in a dependency does not guarantee automatic discovery. The setup command provides explicit project guidance; it cannot guarantee which implementation an agent chooses. Start a new agent session after setup and ask it to summarize the RiftJS guidance to check discovery.
