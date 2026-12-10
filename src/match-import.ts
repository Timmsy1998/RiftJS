import type { MatchDTO } from './responses';
import type { MatchHistoryOptions, MatchlistOptions, RoutingRegion } from './types';
import type { CompleteEndpointMethods } from './endpoints/complete-types';
import { RiotAPIError } from './errors';

/** JSON-serializable acknowledgement state. Treat player identifiers as private application data. */
export interface MatchImportCheckpoint {
    version: 1;
    puuid: string;
    region: RoutingRegion;
    query: Omit<MatchlistOptions, 'start' | 'count'>;
    pageSize: number;
    nextStart: number;
    pendingIds: string[];
    lastPageIds: string[];
    imported: number;
    exhausted: boolean;
    done: boolean;
}
/** Counters are per invocation except totalSaved, which includes resumed acknowledgements. */
export interface MatchImportProgress {
    phase: 'started' | 'page' | 'fetched' | 'saved' | 'completed' | 'error';
    fetched: number;
    saved: number;
    totalSaved: number;
    pending: number;
    elapsedMs: number;
    done: boolean;
}
export interface MatchImportOptions extends MatchHistoryOptions {
    checkpoint?: MatchImportCheckpoint;
    /** Observational callback: errors are ignored and promises are not awaited. */
    onProgress?(progress: Readonly<MatchImportProgress>): void | Promise<void>;
    /** Parallel detail fetches, 1–20. Persistence callbacks serialize in fetch-completion order. Defaults to 1. */
    concurrency?: number;
    /** Resolve only after the match is durably stored. Must tolerate replay after a crash. */
    onMatch(match: MatchDTO, matchId: string): void | Promise<void>;
    /** Persist this snapshot before processing further acknowledgements. */
    onCheckpoint?(checkpoint: MatchImportCheckpoint): void | Promise<void>;
}
type ImportAPI = Pick<CompleteEndpointMethods, 'getMatchIdsByPuuid' | 'getMatch'>;
const integer = (value: number, min: number, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(value) && value >= min && value <= max;
const abort = (signal?: AbortSignal) => { if (signal?.aborted) throw new RiotAPIError('Request canceled', { code: 'ERR_CANCELED' }); };
const validQuery = (query: Record<string, unknown>) => Object.entries(query).every(([key, value]) => value === undefined || (
    ['startTime', 'endTime', 'queue'].includes(key) ? typeof value === 'number' && integer(value, 0) :
    key === 'type' && ['ranked', 'normal', 'tourney', 'tutorial'].includes(value as string)
));
const sameQuery = (a: object, b: object) => JSON.stringify(Object.entries(a).filter(([, v]) => v !== undefined).sort()) === JSON.stringify(Object.entries(b).filter(([, v]) => v !== undefined).sort());

/** At-least-once import: detail fetches overlap; persistence and checkpoints serialize. */
export async function importMatches(api: ImportAPI, puuid: string, options: MatchImportOptions): Promise<MatchImportCheckpoint> {
    if (!puuid || typeof puuid !== 'string') throw new Error('puuid is required');
    if (typeof options.onMatch !== 'function') throw new Error('onMatch is required');
    const concurrency = options.concurrency ?? 1;
    const maxMatches = options.maxMatches ?? Infinity;
    if (!integer(concurrency, 1, 20)) throw new Error('concurrency must be an integer from 1 to 20');
    if (maxMatches !== Infinity && !integer(maxMatches, 0)) throw new Error('maxMatches must be a nonnegative integer');
    const delayMs = options.delayMs ?? 0;
    if (!Number.isFinite(delayMs) || delayMs < 0 || delayMs > 2 ** 31 - 1) throw new Error('Invalid delayMs');
    const { start = 0, count, ...filters } = options.query ?? {};
    const pageSize = options.pageSize ?? count ?? options.checkpoint?.pageSize ?? 100;
    if (!validQuery(filters)) throw new Error('Invalid import query');
    if (!integer(pageSize, 1, 100) || !integer(start, 0)) throw new Error('Invalid pagination');
    let state: MatchImportCheckpoint;
    if (options.checkpoint) {
        const cp = options.checkpoint;
        if (cp.version !== 1 || cp.puuid !== puuid || !cp.region || (options.region !== undefined && cp.region !== options.region) || cp.pageSize !== pageSize ||
            !integer(cp.nextStart, 0) || !integer(cp.imported, 0) || !integer(cp.pageSize, 1, 100) ||
            !Array.isArray(cp.pendingIds) || !Array.isArray(cp.lastPageIds) || cp.pendingIds.length > cp.pageSize || cp.lastPageIds.length > cp.pageSize ||
            ![...cp.pendingIds, ...cp.lastPageIds].every(id => typeof id === 'string' && id.length > 0) || new Set(cp.pendingIds).size !== cp.pendingIds.length || !cp.pendingIds.every(id => cp.lastPageIds.includes(id)) ||
            typeof cp.exhausted !== 'boolean' || typeof cp.done !== 'boolean' || cp.done !== (cp.exhausted && cp.pendingIds.length === 0) ||
            !cp.query || typeof cp.query !== 'object' || Array.isArray(cp.query) || !validQuery(cp.query) || !integer(cp.query.endTime!, 0) ||
            (options.query && (options.query.start !== undefined || !sameQuery({ ...filters, endTime: filters.endTime ?? cp.query.endTime }, cp.query)))) throw new Error('Checkpoint does not match import options');
        state = structuredClone(cp);
    } else {
        if (!options.region) throw new Error('Import region is required');
        state = { version: 1, puuid, region: options.region, query: { ...filters, endTime: filters.endTime ?? Math.floor(Date.now() / 1000) }, pageSize, nextStart: start, pendingIds: [], lastPageIds: [], imported: 0, exhausted: false, done: false };
    }
    const save = async (next: MatchImportCheckpoint) => {
        await options.onCheckpoint?.(structuredClone(next));
        state = next;
    };
    let imported = 0;
    let fetched = 0;
    const started = Date.now();
    const progress = (phase: MatchImportProgress['phase']) => {
        const event = Object.freeze({ phase, fetched, saved: imported, totalSaved: state.imported, pending: state.pendingIds.length, elapsedMs: Date.now() - started, done: state.done });
        try { Promise.resolve(options.onProgress?.(event)).catch(() => {}); } catch { /* Observers cannot interrupt persistence. */ }
    };
    progress('started');
    try {
        abort(options.signal);
        // Save the pinned time window even before the first page, including empty imports.
        await save(state);
        const seen = new Set(state.lastPageIds.filter(id => !state.pendingIds.includes(id)));
        while (!state.done && imported < maxMatches) {
            abort(options.signal);
            if (!state.pendingIds.length) {
                const ids = await api.getMatchIdsByPuuid(puuid, { region: state.region, signal: options.signal, cache: options.cache, priority: options.priority, query: { ...state.query, start: state.nextStart, count: pageSize } });
                const unique = [...new Set(ids)].filter(id => !seen.has(id));
                const exhausted = ids.length < pageSize || !unique.length;
                await save({ ...state, nextStart: state.nextStart + ids.length, pendingIds: unique, lastPageIds: [...new Set(ids)], exhausted, done: exhausted && !unique.length });
                progress('page');
            }
            const batch = state.pendingIds.slice(0, maxMatches - imported);
            let cursor = 0;
            let failed = false;
            let failure: unknown;
            let commits = Promise.resolve();
            await Promise.all(Array.from({ length: Math.min(concurrency, batch.length) }, async () => {
                while (!failed && cursor < batch.length) {
                    const id = batch[cursor++];
                    try {
                        abort(options.signal);
                        const match = await api.getMatch(id, { region: state.region, signal: options.signal, cache: options.cache, priority: options.priority });
                        fetched++;
                        progress('fetched');
                        const commit = commits.then(async () => {
                            if (failed) return;
                            abort(options.signal);
                            await options.onMatch(match, id);
                            const pendingIds = state.pendingIds.filter(pending => pending !== id);
                            await save({ ...state, pendingIds, imported: state.imported + 1, done: state.exhausted && !pendingIds.length });
                            seen.add(id);
                            imported++;
                            progress('saved');
                        });
                        commits = commit.catch(error => { if (!failed) { failed = true; failure = error; } });
                        await commits;
                    } catch (error) { if (!failed) { failed = true; failure = error; } }
                }
            }));
            await commits;
            if (failed) throw failure;
            if (!state.done && imported < maxMatches && delayMs) {
                await new Promise<void>((resolve, reject) => {
                    const signal = options.signal;
                    const cancel = () => { clearTimeout(timer); signal?.removeEventListener('abort', cancel); reject(new RiotAPIError('Request canceled', { code: 'ERR_CANCELED' })); };
                    const timer = setTimeout(() => { signal?.removeEventListener('abort', cancel); resolve(); }, delayMs);
                    signal?.addEventListener('abort', cancel, { once: true });
                    if (signal?.aborted) cancel();
                });
            }
        }
        progress('completed');
        return structuredClone(state);
    } catch (error) { progress('error'); throw error; }
}
