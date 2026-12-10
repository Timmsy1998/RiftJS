// Read-only drift check against Riot's own developer portal. Never creates resources.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export function parseOperations(family, html) {
    const operations = [];
    for (const block of html.split(/<li class="[a-z]+ operation"[^>]*>/).slice(1)) {
        const match = block.match(/href="#([^/]+)\/([A-Z]+)_([^" ]+)"[^>]*>(\/[^<]+)<\/a>/);
        if (!match || match[1] !== family) throw new Error(`Cannot parse operation for ${family}; inspect reference format`);
        const [, , method, name, path] = match;
        operations.push({ id: `${family}.${name}`, method, path, rso: /<input\s[^>]*name="Authorization"/.test(block) });
    }
    if (!operations.length) throw new Error(`No operations parsed for ${family}; inspect reference format`);
    return operations;
}

export function compareOperations(catalog, live) {
    const issues = [];
    for (const operation of live) {
        const entry = catalog.find(e => e.id === operation.id);
        if (!entry) issues.push(`Missing: ${operation.id} ${operation.method} ${operation.path}`);
        else {
            const changes = ['method', 'path', 'rso'].filter(key => entry[key] !== operation[key]);
            if (changes.length) issues.push(`Changed: ${operation.id} (${changes.map(key => `${key}: ${entry[key]} -> ${operation[key]}`).join(', ')})`);
        }
    }
    for (const entry of catalog) if (!live.some(e => e.id === entry.id)) issues.push(`Removed from reference: ${entry.id}`);
    return issues;
}

const clean = html => html.replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const cells = row => [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map(match => match[1]);
const sorted = value => Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)));

/** Capture reference signatures separately from the SDK's corrected/generated DTO schemas. */
export function parseReference(family, html) {
    const operations = parseOperations(family, html);
    const blocks = html.split(/<li class="[a-z]+ operation"[^>]*>/).slice(1);
    for (const [index, block] of blocks.entries()) {
        const operation = operations[index];
        const result = block.match(/<h4>Return value:([\s\S]*?)<\/h4>/);
        const emptyResponse = /<h4>Response Classes<\/h4>\s*<div class="block response_body">\s*<\/div>/.test(block);
        if (!result && !emptyResponse) throw new Error(`Cannot parse response for ${operation.id}`);
        operation.response = result ? clean(result[1]) : 'void';
        operation.parameters = {};
        const models = {};
        let parameterSections = 0;
        for (const section of block.matchAll(/<h4>(Path|Query|Body|Header) Parameters<\/h4>([\s\S]*?)<\/table>/g)) {
            parameterSections++;
            const fields = {};
            for (const row of section[2].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)) {
                const parts = cells(row[1]);
                if (!parts.length) continue;
                const name = clean(parts[0].replace(/<div\b[\s\S]*?<\/div>/g, ''));
                const required = /<div class="required">\s*required\s*<\/div>/.test(parts[0]);
                const type = clean(parts[2] ?? '');
                if (!name || !type || parts.length !== 4) throw new Error(`Cannot parse ${section[1]} parameter for ${operation.id}`);
                if (/authorization|x-riot-token/i.test(name)) continue; // Auth is already represented by rso.
                const values = [...parts[1].matchAll(/<option\b[^>]*>([\s\S]*?)<\/option>/g)].map(m => clean(m[1])).filter(Boolean).sort();
                fields[name] = { type, required, ...(values.length ? { values } : {}) };
            }
            if (Object.keys(fields).length) operation.parameters[section[1].toLowerCase()] = sorted(fields);
        }
        if ([...block.matchAll(/<h4>(?:Path|Query|Body|Header) Parameters<\/h4>/g)].length !== parameterSections) throw new Error(`Cannot parse all parameter sections for ${operation.id}`);
        operation.parameters = sorted(operation.parameters);
        for (const model of block.matchAll(/<h5\b[^>]*>([\s\S]*?)<\/h5>(?:(?!<h5)[\s\S])*?<table\b[^>]*>([\s\S]*?)<\/table>/g)) {
            const name = clean(model[1]);
            const fields = {};
            for (const row of model[2].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)) {
                const parts = cells(row[1]);
                if (!parts.length) continue;
                if (parts.length !== 3 || !clean(parts[0]) || !clean(parts[1])) throw new Error(`Cannot parse model ${family}.${name}`);
                fields[clean(parts[0])] = clean(parts[1]);
            }
            if (models[name] && JSON.stringify(models[name]) !== JSON.stringify(sorted(fields))) throw new Error(`Conflicting model ${family}.${name}`);
            models[name] = sorted(fields);
        }
        if ([...block.matchAll(/<h5\b/g)].length !== Object.keys(models).length) throw new Error(`Cannot parse all models for ${operation.id}`);
        operation.models = sorted(models);
    }
    return { operations: operations.sort((a, b) => a.id.localeCompare(b.id)) };
}

/** Changes carry before/after values, including individual parameter/model fields. */
export function compareReference(before, after, prefix = '') {
    const changes = [];
    const visit = (left, right, path) => {
        if (JSON.stringify(left) === JSON.stringify(right)) return;
        if (left && right && typeof left === 'object' && typeof right === 'object' && !Array.isArray(left) && !Array.isArray(right)) {
            for (const key of [...new Set([...Object.keys(left), ...Object.keys(right)])].sort()) visit(left[key], right[key], path ? `${path}.${key}` : key);
        } else changes.push({ kind: left === undefined ? 'added' : right === undefined ? 'removed' : 'changed', path, ...(left === undefined ? {} : { before: left }), ...(right === undefined ? {} : { after: right }) });
    };
    const normalize = reference => ({ ...reference, operations: Object.fromEntries(reference.operations.map(operation => [operation.id, operation])) });
    visit(normalize(before), normalize(after), prefix);
    return changes;
}

async function get(url) {
    const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`Riot reference returned HTTP ${response.status}`);
    return response;
}
export async function collectReport({ catalog, baseline, fetchReference = get, now = new Date() }) {
    const report = { checkedAt: now.toISOString(), source: 'https://developer.riotgames.com/apis', complete: false, summary: { families: 0, operations: 0, changes: 0, errors: 0 }, families: [], errors: [] };
    let families;
    try {
        const listing = await (await fetchReference(report.source)).text();
        families = new Set(['account-v1']);
        for (const match of listing.matchAll(/api-name="([^"]+)"[^>]*>[\s\S]*?<span class="api_desc">([^<]+)<\/span>/g)) {
            if (match[2].startsWith('League of Legends')) families.add(match[1]);
        }
        if (families.size < 10) throw new Error('Reference format changed; cannot verify API families');
    } catch (error) {
        report.errors.push({ source: report.source, message: error.message });
        report.summary.errors = 1;
        return report;
    }
    report.families = await Promise.all([...new Set([...families, ...Object.keys(baseline.families), ...catalog.map(e => e.id.split('.')[0])])].sort().map(async family => {
        const source = `https://developer.riotgames.com/api-details/${family}`;
        if (!families.has(family)) return { family, source, verified: true, operations: 0, coverage: compareOperations(catalog.filter(e => e.id.startsWith(`${family}.`)), []), changes: [{ kind: 'removed', path: family, before: baseline.families[family] }] };
        try {
            const { html } = await (await fetchReference(source)).json();
            if (typeof html !== 'string') throw new Error('Reference response is missing HTML');
            const live = parseReference(family, html);
            return { family, source, verified: true, operations: live.operations.length,
                coverage: compareOperations(catalog.filter(e => e.id.startsWith(`${family}.`)), live.operations),
                changes: baseline.families[family] ? compareReference(baseline.families[family], live, family) : [{ kind: 'added', path: family, after: live }] };
        } catch (error) { return { family, source, verified: false, error: error.message }; }
    }));
    report.errors.push(...report.families.filter(f => !f.verified).map(f => ({ source: f.source, message: f.error })));
    report.summary = {
        families: report.families.filter(f => f.verified).length,
        operations: report.families.reduce((n, f) => n + (f.operations ?? 0), 0),
        changes: report.families.reduce((n, f) => n + (f.changes?.length ?? 0) + (f.coverage?.length ?? 0), 0),
        errors: report.errors.length,
    };
    report.complete = !report.errors.length;
    return report;
}
export function formatReport(report) {
    const lines = [`Riot reference checked ${report.checkedAt}`, `${report.complete ? 'Complete' : 'INCOMPLETE'}: ${report.summary.operations} operations, ${report.summary.families} API families; ${report.summary.changes} findings, ${report.summary.errors} errors.`];
    for (const family of report.families) {
        if (!family.verified) { lines.push(`ERROR ${family.family}: ${family.error} (${family.source})`); continue; }
        if (!family.changes.length && !family.coverage.length) continue;
        lines.push(`\n${family.family} (${family.source})`, ...family.coverage);
        for (const change of family.changes) lines.push(`${change.kind.toUpperCase()} ${change.path}: ${JSON.stringify(change.before) ?? '(absent)'} -> ${JSON.stringify(change.after) ?? '(absent)'}`);
    }
    if (!report.families.length) for (const error of report.errors) lines.push(`ERROR ${error.source}: ${error.message}`);
    return lines.join('\n');
}
async function main() {
    let format = 'text', output;
    const args = process.argv.slice(2);
    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--format' && ['json', 'text'].includes(args[i + 1])) format = args[++i];
        else if (args[i] === '--output' && args[i + 1] && !args[i + 1].startsWith('--')) output = args[++i];
        else throw new Error('Usage: npm run check:coverage -- [--format text|json] [--output path]');
    }
    const catalog = JSON.parse(await readFile(new URL('../src/endpoints/catalog.json', import.meta.url), 'utf8'));
    const baseline = JSON.parse(await readFile(new URL('./reference/riot-reference.json', import.meta.url), 'utf8'));
    const report = await collectReport({ catalog, baseline });
    const rendered = (format === 'json' ? JSON.stringify(report, null, 2) : formatReport(report)) + '\n';
    if (output) await writeFile(output, rendered);
    process.stdout.write(rendered);
    process.exitCode = report.complete ? report.summary.changes ? 1 : 0 : 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    try { await main(); } catch (error) { console.error(error.message); process.exitCode = 2; }
}
