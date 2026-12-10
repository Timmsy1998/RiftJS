// Read-only drift check against Riot's own developer portal. Never creates resources.
import { readFile } from 'node:fs/promises';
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

async function get(url) {
    const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`Riot reference returned HTTP ${response.status}`);
    return response;
}
async function main() {
    const catalog = JSON.parse(await readFile(new URL('../src/endpoints/catalog.json', import.meta.url), 'utf8'));
    const listing = await (await get('https://developer.riotgames.com/apis')).text();
    const families = new Set(['account-v1']);
    for (const match of listing.matchAll(/api-name="([^"]+)"[^>]*>[\s\S]*?<span class="api_desc">([^<]+)<\/span>/g)) {
        if (match[2].startsWith('League of Legends')) families.add(match[1]);
    }
    if (families.size < 10) throw new Error('Reference format changed; cannot verify API families');
    const live = (await Promise.all([...families].map(async family => {
        const { html } = await (await get(`https://developer.riotgames.com/api-details/${family}`)).json();
        return parseOperations(family, html);
    }))).flat();
    const issues = compareOperations(catalog, live);
    if (issues.length) { console.error(issues.join('\n')); process.exitCode = 1; }
    else console.log(`Verified ${live.length} operations across ${families.size} API families against Riot's reference.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
