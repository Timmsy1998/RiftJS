/** Deliberately excludes Axios config, headers, request and response bodies. */
export class RiotAPIError extends Error {
    readonly status?: number;
    readonly code?: string;
    readonly retryAfterMs?: number;
    readonly rateLimitType?: string;
    constructor(message: string, details: { status?: number; code?: string; retryAfterMs?: number; rateLimitType?: string } = {}) {
        super(message);
        this.name = 'RiotAPIError';
        Object.assign(this, details);
    }
}

