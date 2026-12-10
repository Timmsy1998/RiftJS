import type { ChampionsResponse, ItemsResponse, ChampionDetailsResponse, SummonerSpellsResponse, RunePath, ProfileIconsResponse, MapsResponse, DataDragonRealm, DataDragonContentOptions, DataDragonAssetKind } from './datadragon-types';
import type { AccountDTO, SummonerDTO, MatchDTO, MatchTimelineDTO, LeagueEntryDTO } from './responses';
import type { RiotTransport } from './transport';

export type RegionCode =
    | 'BR1'
    | 'EUN1'
    | 'EUW1'
    | 'JP1'
    | 'KR'
    | 'LA1'
    | 'LA2'
    | 'ME1'
    | 'NA1'
    | 'OC1'
    | 'TR1'
    | 'RU'
    | 'PH2'
    | 'SG2'
    | 'TH2'
    | 'TW2'
    | 'VN2';

export interface RegionHosts {
    platform: string;
    shard: string;
}

export type RegionMap = Record<RegionCode, RegionHosts>;

export interface MatchlistOptions {
    startTime?: number;
    endTime?: number;
    queue?: number;
    type?: 'ranked' | 'normal' | 'tourney' | 'tutorial';
    start?: number;
    count?: number;
}

export interface MatchlistAllPacing {
    delayMs?: number;
    maxMatches?: number | null;
}

export interface MatchDetailsPacing {
    pageDelayMs?: number;
    detailDelayMs?: number;
    maxMatches?: number | null;
}

export interface RankEntry extends LeagueEntryDTO {}

export interface RankEntryWithMetrics extends RankEntry {
    winRate: number;
}

export interface RiotEndpointMethods {
    getAccountByRiotId(riotId: string, tagLine?: string | null, region?: RegionCode): Promise<AccountDTO>;
    getSummonerByPuuid(puuid: string, region?: RegionCode): Promise<SummonerDTO>;
    getRankEntriesByPuuid(puuid: string, region?: RegionCode): Promise<RankEntry[]>;
    getRankByPuuid(
        puuid: string,
        region?: RegionCode
    ): Promise<{ solo: RankEntryWithMetrics | null; flex: RankEntryWithMetrics | null; entries: RankEntry[] }>;
    getMatchlistByPuuid(puuid: string, options?: MatchlistOptions, region?: RegionCode): Promise<string[]>;
    getMatchById(matchId: string, region?: RegionCode): Promise<MatchDTO>;
    getMatchTimelineById(matchId: string, region?: RegionCode): Promise<MatchTimelineDTO>;
    getMatchlistByPuuidAll(
        puuid: string,
        options?: MatchlistOptions,
        region?: RegionCode,
        pacing?: MatchlistAllPacing
    ): Promise<string[]>;
    getMatchesWithDetailsByPuuid(
        puuid: string,
        options?: MatchlistOptions,
        region?: RegionCode,
        pacing?: MatchDetailsPacing
    ): Promise<{ matchIds: string[]; matches: MatchDTO[] }>;
}

export interface RiotEndpointsFactoryArgs {
    client: Pick<RiotTransport, 'get'>;
    defaultRegion: RegionCode;
    regionMap: RegionMap;
    handleError: (error: unknown) => Error;
}

export interface DataDragonEndpointMethods {
    getChampions(options?: DataDragonContentOptions): Promise<ChampionsResponse>;
    getChampion(id: string, options?: DataDragonContentOptions): Promise<ChampionDetailsResponse>;
    getItems(options?: DataDragonRequestOptions): Promise<ItemsResponse>;
    getSummonerSpells(options?: DataDragonRequestOptions): Promise<SummonerSpellsResponse>;
    getRunes(options?: DataDragonRequestOptions): Promise<RunePath[]>;
    getProfileIcons(options?: DataDragonRequestOptions): Promise<ProfileIconsResponse>;
    getMaps(options?: DataDragonRequestOptions): Promise<MapsResponse>;
    getVersions(options?: DataDragonRequestOptions): Promise<string[]>;
    getLanguages(options?: DataDragonRequestOptions): Promise<string[]>;
    getRealm(realm: string, options?: DataDragonRequestOptions): Promise<DataDragonRealm>;
    getAssetUrl(kind: DataDragonAssetKind, filename: string, options?: DataDragonContentOptions): Promise<string>;
    getRuneIconUrl(path: string): string;
}

export type RegionalRoute = 'AMERICAS' | 'EUROPE' | 'ASIA' | 'SEA';
export type RoutingRegion = RegionCode | RegionalRoute;
export interface RateLimitWindow { limit: number; intervalMs: number }
export interface SharedRateLimitWindow extends RateLimitWindow { scope: string; count?: number }
export interface DistributedRateLimitRequest {
    /** Opaque credential-and-host hash. Independent of cache namespaces. */
    key: string;
    method: string;
    limits: SharedRateLimitWindow[];
}
/** acquire atomically reserves all windows or returns a delay without reserving any. Failures stop requests. */
export interface DistributedRateLimiter {
    acquire(request: DistributedRateLimitRequest): Promise<number>;
    observe(request: DistributedRateLimitRequest & { cooldown?: { scope: string; delayMs: number } }): Promise<void>;
}
/** Adapter keys are opaque, credential-scoped and prefixed with the namespace passed to clear. */
export interface CacheAdapter {
    get(key: string): unknown | Promise<unknown>;
    set(key: string, value: unknown, ttlMs: number): void | Promise<void>;
    clear(namespace: string): void | Promise<void>;
}
export interface CacheOptions {
    adapter?: CacheAdapter;
    /** Additional partition within the credential scope. Defaults to default. */
    namespace?: string;
    /** Successful GET response lifetime. Defaults to 30 seconds. */
    ttlMs?: number;
    /** Maximum responses in the default memory adapter. Custom adapters manage their own capacity. Defaults to 1000. */
    maxEntries?: number;
}
export interface MatchHistoryOptions extends EndpointOptions<MatchlistOptions> {
    /** Page size 1–100. Defaults to query.count or 100. */
    pageSize?: number;
    maxMatches?: number;
    delayMs?: number;
}
export interface RiotRateLimitState {
    host: string;
    /** local, app, or an HTTP method and endpoint path template. */
    scope: string;
    limit: number;
    intervalMs: number;
    count: number;
    resetsAt: number;
}
export interface RiotRequestContext {
    /** Monotonic within this client. Deduplicated subscribers have separate IDs. */
    requestId: number;
    host: string;
    endpoint?: string;
    method: string;
    timestamp: number;
}
export type RiotRequestEvent = RiotRequestContext & (
    | { type: 'request:start' }
    | { type: 'request:end'; status: number; durationMs: number }
    | { type: 'request:error'; status?: number; code?: string; durationMs: number }
    | { type: 'cache:hit' | 'request:deduplicated' }
    | { type: 'request:queued'; durationMs: number }
    | { type: 'request:attempt'; attempt: number }
    | { type: 'request:retry'; attempt: number; status: number; delayMs: number }
    | { type: 'rate-limit:wait'; delayMs: number }
    | { type: 'rate-limit:update'; limits: RiotRateLimitState[] }
);

export interface RiotAPIOptions {
    /** Set false when your framework manages environment loading. Defaults to true. */
    loadEnv?: boolean;
    /** Non-blocking telemetry. Exceptions and rejected promises are ignored. No credentials or player identifiers are included. */
    onEvent?: (event: RiotRequestEvent) => void | Promise<void>;
    apiKey?: string;
    region?: RegionCode;
    /** OAuth bearer token obtained through your approved Riot Sign On integration. */
    accessToken?: string;
    /** Validate successful responses against the SDK types; disabled by default. */
    validateResponses?: boolean;
    /** Response cache; disabled by default. */
    cache?: boolean | CacheOptions;
    /** Share concurrent identical GETs; disabled by default. */
    deduplicate?: boolean;
    timeoutMs?: number;
    maxRetries?: number;
    maxRateLimitWaitMs?: number;
    /** Local caps supplement limits learned from Riot response headers. */
    rateLimits?: RateLimitWindow[];
    distributedRateLimiter?: DistributedRateLimiter;
    /** Waiting requests per host, excluding the active request. Defaults to unlimited. */
    maxQueueSize?: number;
}
export type DataDragonOptions = Pick<RiotAPIOptions, 'cache' | 'deduplicate' | 'timeoutMs' | 'maxRetries' | 'maxRateLimitWaitMs' | 'onEvent' | 'validateResponses' | 'maxQueueSize'>;
export interface DataDragonRequestOptions { signal?: AbortSignal; cache?: boolean; priority?: number }

export interface EndpointOptions<Query = Record<string, string | number | boolean | undefined>> {
    region?: RoutingRegion;
    query?: Query;
    /** Skip both cache reads and writes for this request. */
    cache?: boolean;
    signal?: AbortSignal;
    /** Higher integers run first among waiting requests. Equal priorities preserve arrival order. Defaults to 0. */
    priority?: number;
}
export type TournamentRegion = 'BR' | 'EUNE' | 'EUW' | 'JP' | 'LAN' | 'LAS' | 'NA' | 'OCE' | 'PBE' | 'RU' | 'TR' | 'KR' | 'PH' | 'SG' | 'TH' | 'TW' | 'VN';
export interface TournamentProvider { region: TournamentRegion; url: string }
export interface TournamentRegistration { providerId: number; name?: string }
export interface TournamentCodeUpdate {
    allowedParticipants?: string[];
    mapType?: 'SUMMONERS_RIFT' | 'HOWLING_ABYSS';
    pickType?: 'BLIND_PICK' | 'DRAFT_MODE' | 'ALL_RANDOM' | 'TOURNAMENT_DRAFT';
    spectatorType?: 'NONE' | 'LOBBYONLY' | 'ALL';
}
export interface TournamentCodeParameters extends Omit<TournamentCodeUpdate, 'mapType'> {
    mapType: 'SUMMONERS_RIFT' | 'HOWLING_ABYSS' | 'LEAGUE_CLASSIC';
    pickType: NonNullable<TournamentCodeUpdate['pickType']>;
    spectatorType: NonNullable<TournamentCodeUpdate['spectatorType']>;
    teamSize: 1 | 2 | 3 | 4 | 5;
    metadata?: string;
    enoughPlayers?: boolean;
}
