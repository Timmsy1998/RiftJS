import type { CacheAdapter } from './types';

/** Bounded, cloning in-memory adapter. A cache miss is undefined; null is a cacheable value. */
export class MemoryCacheAdapter implements CacheAdapter {
    #entries = new Map<string, { data: unknown; expires: number }>();
    constructor(private readonly maxEntries = 1000) {
        if (!Number.isSafeInteger(maxEntries) || maxEntries < 1) throw new Error('maxEntries must be a positive integer');
    }
    get(key: string): unknown {
        const entry = this.#entries.get(key);
        if (!entry) return undefined;
        this.#entries.delete(key);
        if (entry.expires <= Date.now()) return undefined;
        this.#entries.set(key, entry);
        return structuredClone(entry.data);
    }
    set(key: string, value: unknown, ttlMs: number): void {
        if (!Number.isFinite(ttlMs) || ttlMs <= 0) throw new Error('ttlMs must be positive and finite');
        for (const [k, entry] of this.#entries) if (entry.expires <= Date.now()) this.#entries.delete(k);
        this.#entries.delete(key);
        while (this.#entries.size >= this.maxEntries) this.#entries.delete(this.#entries.keys().next().value!);
        this.#entries.set(key, { data: structuredClone(value), expires: Date.now() + ttlMs });
    }
    clear(namespace: string): void {
        for (const key of this.#entries.keys()) if (key.startsWith(namespace)) this.#entries.delete(key);
    }
}
