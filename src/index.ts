import { config as loadEnv } from 'dotenv';
import dataDragonEndpoints from './endpoints/datadragon';
import riotEndpoints from './endpoints/riot';
import { completeEndpoints } from './endpoints/complete';
import type { CompleteEndpointMethods } from './endpoints/complete-types';
import { RiotAPIError, RiotTransport } from './transport';
import type { RiotAPIOptions, MatchHistoryOptions, DataDragonOptions, DataDragonRequestOptions } from './types';
import type { MatchDTO } from './responses';
import { matchHistory } from './match-history';
import { resolveDataDragonVersion } from './patch';
import type { ChampionSummary, ItemSummary, SummonerSpell, Rune, RunePath, DataDragonContentOptions } from './datadragon-types';
export { resolveDataDragonVersion } from './patch';
export * from './types';
export * from './responses';
export * from './datadragon-types';
export { MemoryCacheAdapter } from './cache';
export { RedisCacheAdapter, RedisRateLimiter } from './redis';
export type { RedisCommand, RedisAdapterOptions } from './redis';
export { ResponseValidationError, validateResponse } from './validation';
export type { ResponseValidationIssue } from './validation';
export * from './match-import';
import { importMatches } from './match-import';
import type { MatchImportOptions, MatchImportCheckpoint } from './match-import';
export type { CompleteEndpointMethods, EndpointDispatcher } from './endpoints/complete-types';
export { RIOT_ENDPOINTS } from './endpoints/complete';
export type { RiotEndpointId } from './endpoints/complete';
export * from './errors';
export * from './match-sync';
import { syncMatches } from './match-sync';
import type { MatchSyncOptions, MatchSyncCheckpoint } from './match-sync';
import type { DataDragonEndpointMethods, RegionCode, RiotEndpointMethods } from './types';

import { regionMap } from './regions';

const parseRegion = (region: string): RegionCode => {
    // Maintainer note (Timmsy): fail fast on bad region input so routing bugs are obvious immediately.
    const upper = region.toUpperCase() as RegionCode;
    if (!regionMap[upper]) throw new Error(`Invalid region: ${region}`);
    return upper;
};

export class RiotAPI implements RiotEndpointMethods {
    public readonly region: RegionCode;
    #client: RiotTransport;
    public callEndpoint!: ReturnType<typeof completeEndpoints>['callEndpoint'];

    public getAccountByRiotId!: RiotEndpointMethods['getAccountByRiotId'];
    public getSummonerByPuuid!: RiotEndpointMethods['getSummonerByPuuid'];
    public getRankEntriesByPuuid!: RiotEndpointMethods['getRankEntriesByPuuid'];
    public getRankByPuuid!: RiotEndpointMethods['getRankByPuuid'];
    public getMatchlistByPuuid!: RiotEndpointMethods['getMatchlistByPuuid'];
    public getMatchById!: RiotEndpointMethods['getMatchById'];
    public getMatchTimelineById!: RiotEndpointMethods['getMatchTimelineById'];
    public getMatchlistByPuuidAll!: RiotEndpointMethods['getMatchlistByPuuidAll'];
    public getMatchesWithDetailsByPuuid!: RiotEndpointMethods['getMatchesWithDetailsByPuuid'];

    constructor(options: RiotAPIOptions = {}) {
        if (options.loadEnv !== false) loadEnv({ quiet: true });
        const apiKey = options.apiKey ?? process.env.RIOT_API_KEY ?? '';
        if (!apiKey.trim() && !options.accessToken?.trim()) throw new Error('RIOT_API_KEY, apiKey or accessToken is required');
        this.region = parseRegion(options.region ?? process.env.REGION ?? 'EUW1');
        this.#client = new RiotTransport(apiKey, options);
        Object.assign(this, completeEndpoints(this.#client, this.region, regionMap));

        // Maintainer note (Timmsy): keep endpoint methods attached here so the class API stays flat for consumers.
        Object.assign(
            this,
            riotEndpoints({
                client: this.#client,
                defaultRegion: this.region,
                regionMap,
                handleError: this._handleError,
            })
        );
    }

    /** Lazily fetch match IDs. Breaking the loop prevents subsequent page requests. */
    iterateMatchIds(puuid: string, options: MatchHistoryOptions = {}): AsyncGenerator<string> {
        return matchHistory(this, puuid, options);
    }

    /** Fetch each match only as the consumer advances. */
    async *iterateMatches(puuid: string, options: MatchHistoryOptions = {}): AsyncGenerator<MatchDTO> {
        for await (const matchId of this.iterateMatchIds(puuid, options)) {
            yield await this.getMatch(matchId, { region: options.region, signal: options.signal, cache: options.cache, priority: options.priority });
        }
    }

    /** Persist matches and save acknowledgement checkpoints for later resumption. */
    importMatches(puuid: string, options: MatchImportOptions): Promise<MatchImportCheckpoint> {
        return importMatches(this, puuid, { ...options, region: options.region ?? options.checkpoint?.region ?? this.region });
    }

    /** Import a pinned incremental window, resuming unfinished work before advancing. */
    syncMatches(puuid: string, options: MatchSyncOptions): Promise<MatchSyncCheckpoint> {
        return syncMatches(this, puuid, { ...options, region: options.region ?? options.checkpoint?.region ?? this.region });
    }

    /** Remove stored responses. In-flight requests may subsequently populate the cache. */
    clearCache(): void | Promise<void> { return this.#client.clearCache(); }

    /** Current local, application and method counters for hosts used by this client. */
    getRateLimitState(): import('./types').RiotRateLimitState[] { return this.#client.getRateLimitState(); }

    private _handleError = (error: unknown): Error => {
        if (error instanceof RiotAPIError) return error;
        return new RiotAPIError('Request failed');
    };
}

export interface RiotAPI extends CompleteEndpointMethods {}

export class DataDragon implements DataDragonEndpointMethods {
    public version: string | null;
    public locale: string;
    #client: RiotTransport;
    #options: DataDragonOptions;

    public getChampions!: DataDragonEndpointMethods['getChampions'];
    public getItems!: DataDragonEndpointMethods['getItems'];

    constructor(version: string | null = null, locale = 'en_US', options: DataDragonOptions = {}) {
        if (version !== null && !/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Invalid Data Dragon version');
        if (!/^[a-z]{2}_[A-Z]{2}$/.test(locale)) throw new Error('Invalid Data Dragon locale');
        this.#options = { ...options };
        this.version = version;
        this.locale = locale;
        this.#client = new RiotTransport('', { ...options, deduplicate: options.deduplicate ?? true, rateLimits: [] }, 'datadragon');
        Object.assign(this, dataDragonEndpoints(options => this.resolveBaseURL(options), this.#client));
    }

    clearCache(): void | Promise<void> { return this.#client.clearCache(); }

    /** Resolve the newest published Data Dragon build for the game's major/minor patch. */
    async getVersionForGame(gameVersion: string, options: DataDragonRequestOptions = {}): Promise<string> {
        return resolveDataDragonVersion(gameVersion, await this.getVersions(options));
    }

    /** Create a pinned client with this locale and transport configuration, leaving this client unchanged. */
    async forMatch(match: { info: { gameVersion: string } }, options: DataDragonRequestOptions = {}): Promise<DataDragon> {
        return new DataDragon(await this.getVersionForGame(match.info.gameVersion, options), this.locale, this.#options);
    }

    /** Numeric match IDs resolve against this client's version and locale. Missing IDs return undefined. */
    async findChampion(id: number | string, options: DataDragonContentOptions = {}): Promise<ChampionSummary | undefined> {
        const key = this.lookupId(id);
        return Object.values((await this.getChampions(options)).data).find(champion => champion.key === key);
    }

    async findItem(id: number | string, options: DataDragonRequestOptions = {}): Promise<ItemSummary | undefined> {
        const key = this.lookupId(id);
        return Object.entries((await this.getItems(options)).data).find(([id]) => id === key)?.[1];
    }

    async findSummonerSpell(id: number | string, options: DataDragonRequestOptions = {}): Promise<SummonerSpell | undefined> {
        const key = this.lookupId(id);
        return Object.values((await this.getSummonerSpells(options)).data).find(spell => spell.key === key);
    }

    async findRune(id: number | string, options: DataDragonRequestOptions = {}): Promise<Rune | undefined> {
        const key = this.lookupId(id);
        for (const path of await this.getRunes(options)) {
            for (const slot of path.slots) {
                const rune = slot.runes.find(rune => String(rune.id) === key);
                if (rune) return rune;
            }
        }
        return undefined;
    }

    async findRunePath(id: number | string, options: DataDragonRequestOptions = {}): Promise<RunePath | undefined> {
        const key = this.lookupId(id);
        return (await this.getRunes(options)).find(path => String(path.id) === key);
    }

    private lookupId(id: number | string): string {
        const value = typeof id === 'string' && /^\d+$/.test(id) ? Number(id) : id;
        if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new Error('Invalid Data Dragon numeric ID');
        return String(value);
    }

    private async resolveBaseURL(options: DataDragonRequestOptions = {}): Promise<string> {
        if (this.version !== null && !/^\d+\.\d+\.\d+$/.test(this.version)) throw new Error('Invalid Data Dragon version');
        if (!/^[a-z]{2}_[A-Z]{2}$/.test(this.locale)) throw new Error('Invalid Data Dragon locale');
        if (!this.version) {
            const response = await this.#client.request<string[]>({ url: 'https://ddragon.leagueoflegends.com/api/versions.json', ...options, method: 'GET' }, false, 'datadragon.getVersions');
            const latest = Array.isArray(response.data) ? response.data[0] : null;
            if (typeof latest !== 'string' || !/^\d+\.\d+\.\d+$/.test(latest)) throw new Error('Could not resolve latest Data Dragon version');
            if (this.version === null) this.version = latest;
        }
        // Validate again after asynchronous discovery: public configuration may have changed.
        if (!/^\d+\.\d+\.\d+$/.test(this.version) || !/^[a-z]{2}_[A-Z]{2}$/.test(this.locale)) throw new Error('Invalid Data Dragon version or locale');
        return `https://ddragon.leagueoflegends.com/cdn/${this.version}/data/${this.locale}`;
    }
}

export interface DataDragon extends DataDragonEndpointMethods {}
