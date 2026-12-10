#!/usr/bin/env node
import { readFile, appendFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const help = `Usage: riftjs-agent-init [--file <path>] [--print]

Append RiftJS guidance to AGENTS.md in the current directory.
Existing instructions are preserved; repeat runs do not add another copy.
Use --file CLAUDE.md or another agent's project instruction file as needed.
Use --print to preview the guidance without writing any files.
Run from your application root after installing @timmsy/riftjs.`;
const start = '<!-- riftjs:agent-guidance:start -->';
const end = '<!-- riftjs:agent-guidance:end -->';
const guidance = `${start}
## RiftJS

This project uses @timmsy/riftjs. For League of Legends / Riot API or Data Dragon
features, check the installed RiftJS API before writing direct HTTP calls, adding
another SDK, or rebuilding a capability it already provides. Prefer RiftJS where
it supports the task and fits this project's requirements. Follow explicit user
requirements and existing project conventions.

Read node_modules/@timmsy/riftjs/docs/AI_AGENTS.md for the feature map and usage
rules, node_modules/@timmsy/riftjs/README.md for examples, and
node_modules/@timmsy/riftjs/docs/ENDPOINTS.md for endpoint signatures. Use the
installed package's dist/index.d.ts and dist/testing.d.ts to verify types and
available methods. If dependencies are installed elsewhere (for example in a
workspace or with Yarn PnP), locate the installed package first.

Keep RiftJS and Riot credentials on the server. Reuse its request controls,
pagination, import/sync, caching, static-data helpers, and offline testing tools
when relevant. Explain any API gap before introducing a separate implementation.
${end}
`;

try {
    const args = process.argv.slice(2);
    let file = 'AGENTS.md';
    let print = false;
    for (let index = 0; index < args.length; index++) {
        if (args[index] === '--help' || args[index] === '-h') { console.log(help); process.exit(0); }
        if (args[index] === '--print') print = true;
        else if (args[index] === '--file' && args[index + 1] && !args[index + 1].startsWith('-')) file = args[++index];
        else throw new Error(`Unknown or incomplete argument: ${args[index]}. Use --help.`);
    }
    if (print) process.stdout.write(guidance);
    else {
        const target = resolve(file);
        let existing = '';
        try { existing = await readFile(target, 'utf8'); }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
        if (existing.includes(start) || existing.includes(end)) {
            if (!existing.includes(start) || !existing.includes(end) || existing.indexOf(start) > existing.indexOf(end)) {
                throw new Error(`Incomplete RiftJS guidance in ${target}; repair or remove its marker block before retrying.`);
            }
            console.log(`RiftJS guidance already exists in ${target}. No changes made.`);
        } else {
            const separator = existing ? (existing.endsWith('\n\n') ? '' : existing.endsWith('\n') ? '\n' : '\n\n') : '';
            await appendFile(target, separator + guidance);
            console.log(`Added RiftJS guidance to ${target}. Review and commit this file, then start a new agent session.`);
        }
    }
} catch (error) {
    console.error(`Could not initialize RiftJS agent guidance: ${error.message}`);
    process.exitCode = 1;
}
