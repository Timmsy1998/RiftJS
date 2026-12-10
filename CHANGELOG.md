# Changelog

## 4.0.0 — unreleased

- Add status/code-based error classification and type guards with narrowed HTTP status types, including retry-status helpers.
- Add incremental match sync with pinned resumable windows, overlap deduplication, durable checkpoints, and a completed watermark that advances only after acknowledgement.
- Add typed Data Dragon ID lookups for champion summaries, items, summoner spells, individual runes, and rune paths using the client's selected patch and locale.

- Add distributed rate-limit adapters and atomic Redis reservations, shared learned windows, and 429 cooldowns with credential/host isolation.
- Add per-host queue bounds and integer request priorities with stable FIFO ties and cancellation cleanup.
- Add immutable match-import progress events with fetched, acknowledged, resumed-total, pending, elapsed, and completion state.
- Add patch-aware Data Dragon version resolution and match-pinned clients that preserve locale and constructor controls.
- Include optional Redis cache/rate adapters without a Redis client dependency, plus real Redis integration checks in CI.

- Add resumable match imports with JSON checkpoints, pinned history windows, bounded detail workers, serialized persistence callbacks, and at-least-once recovery.
- Add opt-in runtime response validation generated from SDK types, typed standalone assertions, and sanitized validation issues.
- Add offline endpoint mocks, request recording, and account/summoner/match fixtures through the ESM/CommonJS `@timmsy/riftjs/testing` entrypoint.
- Support synchronous/asynchronous shared cache adapters with credential-scoped opaque keys, bounded memory storage, scoped clearing, and sanitized adapter errors.
- Give Data Dragon configurable timeouts, retries, cancellation, caching, deduplication, validation, and request events.

- Expand typed Data Dragon support with champion details, summoner spells, runes, profile icons, maps, versions, languages, realms, mode-specific content, and validated image URLs. Share initial version discovery and honor subsequent version/locale changes.
- Add typed request lifecycle, queue, retry, cache, deduplication, and rate-limit hooks, plus detached rate-counter snapshots. Keep credentials and player data out of events and isolate hook failures.
- Compare live reference parameter signatures and response models with a reviewed 2026-12-10 snapshot. Report family additions/removals, per-family failures, before/after values, JSON output, and distinct drift/incomplete exit codes.

- Patch Next.js/React example dependencies and the locked follow-redirects dependency to address published advisories.

- Add nested response DTOs and endpoint-specific query options for all 53 Riot operations, convenience methods, and Data Dragon champion/item data. Infer dispatcher responses from catalog IDs.
- Add lazy `iterateMatchIds` and `iterateMatches` async iterators with filters, bounded paging, duplicate suppression, early exit, and cancellation.
- Add opt-in bounded TTL/LRU response caching, `clearCache()`, per-request cache bypass, and independent request deduplication with subscriber-aware cancellation.

- Refresh all 53 Riot operations against the official reference on 2026-12-10. Replace removed replay-by-PUUID access with `getMatchReplays(options?)` / `match-v5.getReplayByAccessToken`, using `/lol/match/v5/matches/replays` and an RSO bearer token.
- Add Middle East (`ME1`) routing and route legacy `PH2`/`TH2` selections to the merged `SG2` server.
- Detect authentication drift as well as operation, path, and HTTP method changes, with offline regression coverage.

- Bundle searchable offline HTML API documentation and a `riftjs-docs` command to browse it locally.
- Add all 53 operations in the current Riot League of Legends/shared Account reference, including Tournament V5, Tournament Stub V5, RSO match access, replays, champion mastery, challenges, Clash, spectator, rotations, and status.
- Add a frozen endpoint catalog, restricted generic dispatcher, typed arguments and tournament bodies, explicit routing options, and cancellation.
- Protect credentials using JavaScript private fields, allowlisted HTTPS hosts, disabled redirects, finite timeouts, encoded paths, and sanitized errors.
- Add configurable local rate windows, Riot application/method header tracking, persistent 429 cooldowns, and bounded retries for safe GETs. Mutations never retry automatically.
- Correct SEA Account routing to Asia and validate tournament bodies and match pagination.
- Add offline tests, public-reference drift checks, CI, dependency update configuration, and published endpoint documentation.
- Add explicit ES module/CommonJS exports with shared class identity and declarations for NodeNext and bundler resolution.
- Add `loadEnv: false`, reject browser imports, and document secure server integration for Node.js, Next.js, and Nuxt.
- Add runnable framework examples and CI production-build/HTTP checks against an installed npm tarball.
- Update Axios and dotenv dependencies.
- Use modern Node module resolution so TypeScript 7 dependency updates pass build and consumer checks.
- Automatically create semantic version tags and publish after successful main-branch CI, with independent registry retries.
- Enable npm trusted publishing with OIDC, force the correct scoped registry, and explain registry authorization failures.
- Build before packing in framework integration checks so lifecycle logs cannot corrupt the tarball JSON metadata.

Breaking changes: browser imports are rejected; Node.js 22+ is required; the public API key/raw client are no longer exposed; Riot errors omit raw upstream messages; all Riot requests now have default rate pacing, timeouts, and retries. `npm test` is offline; use `npm run test:endpoints` for live smoke checks. Existing convenience method call signatures remain supported. Response types now use DTOs, and query options reject unsupported fields; callers relying on broad records or arbitrary query fields may need to update their annotations.
