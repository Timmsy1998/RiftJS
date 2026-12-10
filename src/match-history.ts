import type { CompleteEndpointMethods } from './endpoints/complete-types';
import type { MatchHistoryOptions } from './types';
import { RiotAPIError } from './transport';

const canceled = () => new RiotAPIError('Request canceled', { code: 'ERR_CANCELED' });
const pause = (ms: number, signal?: AbortSignal): Promise<void> => new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(canceled()); return; }
    const abort = () => { clearTimeout(timer); signal?.removeEventListener('abort', abort); reject(canceled()); };
    const timer = setTimeout(() => { signal?.removeEventListener('abort', abort); resolve(); }, ms);
    signal?.addEventListener('abort', abort, { once: true });
});

export async function* matchHistory(api: Pick<CompleteEndpointMethods, 'getMatchIdsByPuuid'>, puuid: string, options: MatchHistoryOptions): AsyncGenerator<string> {
    const { query = {}, signal, maxMatches = Infinity, delayMs = 0 } = options;
    const pageSize = options.pageSize ?? query.count ?? 100;
    let start = query.start ?? 0;
    if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100) throw new Error('pageSize must be an integer from 1 to 100');
    if (!Number.isSafeInteger(start) || start < 0) throw new Error('start must be a nonnegative integer');
    if (maxMatches !== Infinity && (!Number.isSafeInteger(maxMatches) || maxMatches < 0)) throw new Error('maxMatches must be a nonnegative integer');
    if (!Number.isFinite(delayMs) || delayMs < 0 || delayMs > 2 ** 31 - 1) throw new Error('delayMs must be between 0 and 2147483647');
    let yielded = 0;
    const seen = new Set<string>();
    while (yielded < maxMatches) {
        if (signal?.aborted) throw canceled();
        const count = Math.min(pageSize, maxMatches - yielded);
        const ids = await api.getMatchIdsByPuuid(puuid, { region: options.region, signal, cache: options.cache, priority: options.priority, query: { ...query, start, count } });
        let added = 0;
        for (const id of ids) {
            if (signal?.aborted) throw canceled();
            if (seen.has(id)) continue;
            seen.add(id); added++; yielded++;
            yield id;
            if (yielded >= maxMatches) return;
        }
        if (ids.length < count || !added) return;
        start += ids.length;
        if (delayMs) await pause(delayMs, signal);
    }
}
