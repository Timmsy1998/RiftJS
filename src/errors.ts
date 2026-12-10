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


export type RiotHTTPError<Status extends number = number> = RiotAPIError & { readonly status: Status };
export type RiotErrorKind = 'authentication' | 'not-found' | 'rate-limit' | 'upstream' | 'canceled' | 'timeout' | 'request' | 'unknown';
/** Narrow caught values without accepting arbitrary objects that resemble SDK errors. */
export const isRiotAPIError = (error: unknown): error is RiotAPIError => error instanceof RiotAPIError;
/** Classification uses status/code only; upstream response text is never inspected. */
export function getRiotErrorKind(error: unknown): RiotErrorKind {
    if (!isRiotAPIError(error)) return 'unknown';
    if (error.code === 'ERR_CANCELED') return 'canceled';
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') return 'timeout';
    if (error.status === 401 || error.status === 403) return 'authentication';
    if (error.status === 404) return 'not-found';
    if (error.status === 429) return 'rate-limit';
    if (error.status !== undefined && error.status >= 500 && error.status <= 599) return 'upstream';
    if (error.status !== undefined && error.status >= 400 && error.status <= 499) return 'request';
    return 'unknown';
}
export const isAuthenticationError = (error: unknown): error is RiotHTTPError<401 | 403> => getRiotErrorKind(error) === 'authentication';
export const isNotFoundError = (error: unknown): error is RiotHTTPError<404> => getRiotErrorKind(error) === 'not-found';
export const isRateLimitError = (error: unknown): error is RiotHTTPError<429> => getRiotErrorKind(error) === 'rate-limit';
export const isUpstreamError = (error: unknown): error is RiotHTTPError => getRiotErrorKind(error) === 'upstream';
/** Matches automatic GET retry statuses. This is not permission to replay writes. */
export const isRetryableError = (error: unknown): error is RiotHTTPError<429 | 500 | 502 | 503 | 504> => isRiotAPIError(error) && [429, 500, 502, 503, 504].includes(error.status ?? 0);
