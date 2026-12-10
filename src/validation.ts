import schemas from './response-schemas.json';
import { RiotAPIError } from './errors';
import type { RiotEndpointResponses } from './responses';

export interface ResponseValidationIssue { path: string; expected: string }
export class ResponseValidationError extends RiotAPIError {
    readonly endpoint: string;
    readonly issues: readonly ResponseValidationIssue[];
    constructor(endpoint: string, issues: ResponseValidationIssue[]) {
        super(`Response validation failed for ${endpoint}`, { code: 'RESPONSE_VALIDATION' });
        this.name = 'ResponseValidationError';
        this.endpoint = endpoint;
        this.issues = Object.freeze(issues.map(issue => Object.freeze({ ...issue })));
    }
}
interface Schema {
    ref?: string; const?: unknown; type?: string; anyOf?: Schema[];
    items?: Schema; properties?: Record<string, { optional: boolean; schema: Schema }>; values?: Schema;
}
const definitions = schemas.definitions as Record<string, Schema>;
/** Rejects shape mismatches, allows extra fields, and never includes response values in errors. */
export function validateResponse<K extends keyof RiotEndpointResponses>(endpoint: K, value: unknown): asserts value is RiotEndpointResponses[K];
export function validateResponse(endpoint: string, value: unknown): void;
export function validateResponse(endpoint: string, value: unknown): void {
    const root = (schemas.endpoints as Record<string, Schema>)[endpoint];
    if (!root) throw new Error('Unknown response schema');
    const issues: ResponseValidationIssue[] = [];
    const check = (schema: Schema, data: unknown, path: string, output: ResponseValidationIssue[], depth: number): void => {
        if (output.length >= 20) return;
        const fail = (expected: string) => { output.push({ path, expected }); };
        if (depth > 100) { fail('maximum nesting depth 100'); return; }
        if (!Object.keys(schema).length) return;
        if (schema.ref !== undefined) { check(definitions[schema.ref], data, path, output, depth + 1); return; }
        if ('const' in schema) { if (data !== schema.const) fail(JSON.stringify(schema.const)); return; }
        if (schema.anyOf) {
            for (const branch of schema.anyOf) { const errors: ResponseValidationIssue[] = []; check(branch, data, path, errors, depth + 1); if (!errors.length) return; }
            fail('one of the declared types'); return;
        }
        if (schema.type === 'array') {
            if (!Array.isArray(data)) { fail('array'); return; }
            for (let i = 0; i < data.length && output.length < 20; i++) check(schema.items!, data[i], `${path}[${i}]`, output, depth + 1);
        } else if (schema.type === 'object') {
            if (data === null || typeof data !== 'object' || Array.isArray(data)) { fail('object'); return; }
            const record = data as Record<string, unknown>;
            for (const [key, property] of Object.entries(schema.properties ?? {})) {
                if (!Object.prototype.hasOwnProperty.call(record, key) && property.optional) continue;
                check(property.schema, Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined, `${path}.${key}`, output, depth + 1);
            }
            if (schema.values) for (const [key, value] of Object.entries(record)) {
                if (output.length >= 20) break;
                if (!Object.prototype.hasOwnProperty.call(schema.properties ?? {}, key)) check(schema.values, value, `${path}[*]`, output, depth + 1);
            }
        } else if (schema.type === 'undefined' && data === '') {
            // Axios represents an empty HTTP response body as an empty string.
            return;
        } else if (schema.type === 'null' ? data !== null : typeof data !== schema.type || (schema.type === 'number' && !Number.isFinite(data))) fail(schema.type!);
    };
    check(root, value, '$', issues, 0);
    if (issues.length) throw new ResponseValidationError(endpoint, issues);
}
