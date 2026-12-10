/** Offline helpers. Import from @timmsy/riftjs/testing. */
import type { AxiosRequestConfig, AxiosResponse } from 'axios';
import { AxiosHeaders } from 'axios';
import { RiotAPI } from './index';
import { RiotAPIError } from './errors';
import { regionMap } from './regions';
import { completeEndpoints, RIOT_ENDPOINTS } from './endpoints/complete';
import riotEndpoints from './endpoints/riot';
import { validateResponse } from './validation';
import type { RiotEndpointId } from './endpoints/complete-types';
import type { AccountDTO, SummonerDTO, MatchDTO, RiotEndpointResponses, RiotEndpointQueries } from './responses';
import type { RegionCode } from './types';

export interface MockRequest<K extends RiotEndpointId = RiotEndpointId> {
    endpoint: K;
    params: Record<string, string>;
    query: RiotEndpointQueries[K];
    body: unknown;
    host: string;
    signal?: AbortSignal;
    priority?: number;
}
export type MockHandler<K extends RiotEndpointId> = RiotEndpointResponses[K] | ((request: MockRequest<K>) => RiotEndpointResponses[K] | Promise<RiotEndpointResponses[K]>);
export type MockHandlers = { [K in RiotEndpointId]?: MockHandler<K> };
export interface MockRiotAPIOptions { region?: RegionCode; validateResponses?: boolean }

/** Uses the real endpoint wrappers and import helpers, with no network fallback. */
export class MockRiotAPI extends RiotAPI {
    #calls: MockRequest[] = [];
    #handlers: MockHandlers;
    constructor(handlers: MockHandlers = {}, options: MockRiotAPIOptions = {}) {
        super({ apiKey: 'offline-mock', accessToken: 'offline-mock', loadEnv: false, region: options.region ?? 'EUW1' });
        this.#handlers = { ...handlers };
        const request = async <T>(config: AxiosRequestConfig & { priority?: number }, _rso = false, endpoint?: string): Promise<AxiosResponse<T>> => {
            if (config.signal?.aborted) throw new RiotAPIError('Request canceled', { code: 'ERR_CANCELED' });
            const target = new URL(config.url!, config.baseURL);
            const descriptor = RIOT_ENDPOINTS.find(e => e.id === endpoint) ?? RIOT_ENDPOINTS.find(e => e.method === config.method?.toUpperCase() && new RegExp('^' + e.path.replace(/\{[^}]+\}/g, '[^/]+') + '$').test(target.pathname));
            if (!descriptor) throw new Error('Unknown mocked endpoint');
            const keys = [...descriptor.path.matchAll(/\{([^}]+)\}/g)].map(match => match[1]);
            const values = new RegExp('^' + descriptor.path.replace(/\{[^}]+\}/g, '([^/]+)') + '$').exec(target.pathname)!;
            const call: MockRequest = {
                endpoint: descriptor.id as RiotEndpointId,
                params: Object.fromEntries(keys.map((key, i) => [key, decodeURIComponent(values[i + 1])])),
                query: structuredClone(config.params ?? {}), body: structuredClone(config.data), host: target.hostname,
                signal: config.signal as AbortSignal | undefined, priority: config.priority,
            };
            this.#calls.push({ ...call, params: { ...call.params }, query: structuredClone(call.query), body: structuredClone(call.body) });
            const handler = Object.prototype.hasOwnProperty.call(this.#handlers, call.endpoint) ? this.#handlers[call.endpoint] : undefined;
            if (handler === undefined) throw new Error(`No mock handler for ${call.endpoint}`);
            const signal = call.signal;
            const data = await new Promise<unknown>((resolve, reject) => {
                const cancel = () => { signal?.removeEventListener('abort', cancel); reject(new RiotAPIError('Request canceled', { code: 'ERR_CANCELED' })); };
                signal?.addEventListener('abort', cancel, { once: true });
                if (signal?.aborted) { cancel(); return; }
                Promise.resolve().then(() => typeof handler === 'function' ? (handler as (request: MockRequest) => unknown)(call) : handler).then(
                    value => { signal?.removeEventListener('abort', cancel); resolve(value); },
                    error => { signal?.removeEventListener('abort', cancel); reject(error); },
                );
            });
            if (options.validateResponses) validateResponse(call.endpoint, data);
            return { data: structuredClone(data) as T, status: 200, statusText: 'OK', headers: {}, config: { headers: new AxiosHeaders() } };
        };
        Object.assign(this, completeEndpoints({ request }, this.region, regionMap));
        Object.assign(this, riotEndpoints({
            client: { get: <T>(url: string, config: AxiosRequestConfig = {}) => request<T>({ ...config, url, method: 'GET' }) },
            defaultRegion: this.region, regionMap, handleError: error => error instanceof Error ? error : new Error('Mock request failed'),
        }));
    }
    /** Detached call records. Abort signals retain their original identity. */
    get calls(): readonly MockRequest[] {
        return this.#calls.map(call => ({ ...call, params: { ...call.params }, query: structuredClone(call.query), body: structuredClone(call.body) }));
    }
    resetCalls(): void { this.#calls = []; }
    setHandler<K extends RiotEndpointId>(endpoint: K, handler: MockHandler<K>): void {
        (this.#handlers as Record<string, unknown>)[endpoint] = handler;
    }
}
export function createMockRiotAPI(handlers: MockHandlers = {}, options: MockRiotAPIOptions = {}): MockRiotAPI {
    return new MockRiotAPI(handlers, options);
}

export function createAccountFixture(overrides: Partial<AccountDTO> = {}): AccountDTO {
    return { puuid: 'fixture-puuid', gameName: 'Fixture Player', tagLine: 'TEST', ...structuredClone(overrides) };
}
export function createSummonerFixture(overrides: Partial<SummonerDTO> = {}): SummonerDTO {
    return { puuid: 'fixture-puuid', profileIconId: 1, revisionDate: 0, summonerLevel: 30, ...structuredClone(overrides) };
}
export interface MatchFixtureOverrides {
    metadata?: Partial<MatchDTO['metadata']>;
    info?: Partial<MatchDTO['info']>;
}
export function createMatchFixture(overrides: MatchFixtureOverrides = {}): MatchDTO {
    return {
        metadata: { dataVersion: '2', matchId: 'EUW1_1', participants: [], ...structuredClone(overrides.metadata) },
        info: {
            endOfGameResult: 'GameComplete', gameCreation: 0, gameDuration: 1800, gameEndTimestamp: 1800000,
            gameId: 1, gameMode: 'CLASSIC', gameName: 'fixture', gameStartTimestamp: 0,
            gameType: 'MATCHED_GAME', gameVersion: '16.24.1', mapId: 11,
            participants: [], platformId: 'EUW1', queueId: 420, teams: [], tournamentCode: '',
            ...structuredClone(overrides.info),
        },
    };
}
