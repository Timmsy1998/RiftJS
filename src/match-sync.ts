import { importMatches } from './match-import';
import type { MatchImportCheckpoint, MatchImportOptions } from './match-import';
import type { CompleteEndpointMethods } from './endpoints/complete-types';
import type { MatchlistOptions, RoutingRegion } from './types';

type SyncQuery = Omit<MatchlistOptions, 'start' | 'count' | 'endTime'>;
export interface MatchSyncCheckpoint {
    version: 1;
    puuid: string;
    region: RoutingRegion;
    query: SyncQuery;
    overlapSeconds: number;
    /** Advances only after the entire pinned window is acknowledged. Epoch seconds. */
    syncedThrough: number | null;
    recentIds: string[];
    active?: { checkpoint: MatchImportCheckpoint; seenIds: string[] };
}
export interface MatchSyncOptions extends Omit<MatchImportOptions, 'checkpoint' | 'query' | 'onCheckpoint' | 'onProgress'> {
    checkpoint?: MatchSyncCheckpoint;
    query?: SyncQuery;
    /** Re-read this many seconds before the completed watermark. Defaults to 300. */
    overlapSeconds?: number;
    /** Pin the new window's upper bound, in epoch seconds. Defaults to now. */
    endTime?: number;
    onCheckpoint?(checkpoint: MatchSyncCheckpoint): void | Promise<void>;
}
const integer = (n: number) => Number.isSafeInteger(n) && n >= 0;
const ids = (value: unknown): value is string[] => Array.isArray(value) && value.every(id => typeof id === 'string' && id.length > 0) && new Set(value).size === value.length;
const same = (a: object, b: object) => JSON.stringify(Object.entries(a).filter(([, v]) => v !== undefined).sort()) === JSON.stringify(Object.entries(b).filter(([, v]) => v !== undefined).sort());

/** Repeated, pinned imports with overlap and durable deduplication across adjacent windows. */
export async function syncMatches(api: Pick<CompleteEndpointMethods, 'getMatchIdsByPuuid' | 'getMatch'>, puuid: string, options: MatchSyncOptions): Promise<MatchSyncCheckpoint> {
    const cp = options.checkpoint;
    const region = options.region ?? cp?.region;
    const overlapSeconds = options.overlapSeconds ?? cp?.overlapSeconds ?? 300;
    const query = options.query ?? cp?.query ?? {};
    if (!puuid || typeof puuid !== 'string' || !region || !integer(overlapSeconds) || typeof options.onMatch !== 'function') throw new Error('Invalid match sync options');
    if (!query || typeof query !== 'object' || Array.isArray(query) || Object.entries(query).some(([key, value]) => value !== undefined && (
        ['startTime', 'queue'].includes(key) ? typeof value !== 'number' || !integer(value) : key !== 'type' || !['ranked', 'normal', 'tourney', 'tutorial'].includes(value as string)
    ))) throw new Error('Invalid sync query');
    if (cp && (cp.version !== 1 || cp.puuid !== puuid || cp.region !== region || cp.overlapSeconds !== overlapSeconds || !cp.query || typeof cp.query !== 'object' || Array.isArray(cp.query) || !same(cp.query, query) ||
        (cp.syncedThrough !== null && !integer(cp.syncedThrough)) || !ids(cp.recentIds) ||
        (cp.active !== undefined && (!cp.active || !ids(cp.active.seenIds) || !cp.active.checkpoint)))) throw new Error('Checkpoint does not match sync options');
    let state: MatchSyncCheckpoint = cp ? structuredClone(cp) : { version: 1, puuid, region, query: { ...query }, overlapSeconds, syncedThrough: null, recentIds: [] };
    const endTime = options.endTime ?? state.active?.checkpoint.query.endTime ?? Math.floor(Date.now() / 1000);
    const startTime = Math.max(query.startTime ?? 0, state.syncedThrough === null ? 0 : Math.max(0, state.syncedThrough - overlapSeconds));
    if (!integer(endTime) || endTime < startTime || (state.syncedThrough !== null && endTime < state.syncedThrough) ||
        (state.active && options.endTime !== undefined && endTime !== state.active.checkpoint.query.endTime)) throw new Error('Invalid sync endTime');
    const windowQuery = { ...query, startTime, endTime };
    if (state.active && !same(state.active.checkpoint.query, windowQuery)) throw new Error('Checkpoint does not match sync window');
    const known = new Set([...state.recentIds, ...(state.active?.seenIds ?? [])]);
    const windowIds = new Set(state.active?.seenIds ?? []);
    const save = async (next: MatchSyncCheckpoint) => {
        await options.onCheckpoint?.(structuredClone(next));
        state = next;
    };
    const imported = await importMatches(api, puuid, {
        ...options, region, query: windowQuery, checkpoint: state.active?.checkpoint,
        onMatch: async (match, id) => {
            if (!known.has(id)) await options.onMatch(match, id);
            known.add(id);
            windowIds.add(id);
        },
        onCheckpoint: async checkpoint => {
            await save({ ...state, active: { checkpoint, seenIds: [...windowIds] } });
        },
    });
    if (imported.done) {
        await save({ version: 1, puuid, region, query: { ...query }, overlapSeconds, syncedThrough: endTime, recentIds: [...windowIds] });
    }
    return structuredClone(state);
}
