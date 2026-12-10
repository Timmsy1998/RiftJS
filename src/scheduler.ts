import { RiotAPIError } from './errors';
interface Waiting { priority: number; grant(): void; cancel(): void }
/** One active request per host; priorities never preempt active work. */
export class RequestScheduler {
    #active = false;
    #waiting: Waiting[] = [];
    constructor(private readonly capacity: number) {}
    acquire(priority: number, signal?: AbortSignal): Promise<() => void> {
        return new Promise((resolve, reject) => {
            const canceled = () => new RiotAPIError('Request canceled', { code: 'ERR_CANCELED' });
            if (signal?.aborted) { reject(canceled()); return; }
            const release = () => {
                const next = this.#waiting.shift();
                if (next) next.grant(); else this.#active = false;
            };
            if (!this.#active) { this.#active = true; resolve(release); return; }
            if (this.#waiting.length >= this.capacity) { reject(new RiotAPIError('Request queue is full', { code: 'QUEUE_FULL' })); return; }
            const entry: Waiting = {
                priority,
                grant: () => { signal?.removeEventListener('abort', entry.cancel); resolve(release); },
                cancel: () => {
                    const index = this.#waiting.indexOf(entry);
                    if (index < 0) return;
                    this.#waiting.splice(index, 1); signal?.removeEventListener('abort', entry.cancel); reject(canceled());
                },
            };
            this.#waiting.push(entry);
            this.#waiting.sort((a, b) => b.priority - a.priority);
            signal?.addEventListener('abort', entry.cancel, { once: true });
        });
    }
}
