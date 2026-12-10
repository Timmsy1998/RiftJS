const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, readFileSync, writeFileSync, readdirSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { spawnSync } = require('node:child_process');

const command = join(__dirname, '../bin/agent-init.mjs');
function application(run) {
    const cwd = mkdtempSync(join(tmpdir(), 'riftjs-agent-'));
    const cli = (...args) => spawnSync(process.execPath, [command, ...args], { cwd, encoding: 'utf8' });
    try { run(cwd, cli); }
    finally { rmSync(cwd, { recursive: true, force: true }); }
}

test('agent setup creates project guidance and repeat runs preserve user edits', () => application((cwd, cli) => {
    assert.equal(cli().status, 0);
    const target = join(cwd, 'AGENTS.md');
    const initial = readFileSync(target, 'utf8');
    assert.match(initial, /node_modules\/@timmsy\/riftjs\/docs\/AI_AGENTS.md/);
    assert.match(initial, /Prefer RiftJS where/);
    const edited = initial.replace('## RiftJS', '## Our RiftJS conventions') + '\nKeep our existing architecture.\n';
    writeFileSync(target, edited);
    const second = cli();
    assert.equal(second.status, 0);
    assert.match(second.stdout, /already exists/);
    assert.equal(readFileSync(target, 'utf8'), edited);
}));

test('agent setup appends without changing existing instructions and supports custom files', () => application((cwd, cli) => {
    for (const [index, existing] of ['', '# Team rules', '# Team rules\n', '# Team rules\n\n', '# Team rules\r\n'].entries()) {
        const file = `custom instructions ${index}.md`;
        const target = join(cwd, file);
        writeFileSync(target, existing);
        assert.equal(cli('--file', file).status, 0);
        const result = readFileSync(target, 'utf8');
        assert.ok(result.startsWith(existing));
        assert.equal(result.match(/<!-- riftjs:agent-guidance:start -->/g).length, 1);
        if (existing) assert.match(result, /\n\n<!-- riftjs:agent-guidance:start -->/);
    }
    assert.ok(!readdirSync(cwd).includes('AGENTS.md'));
}));

test('preview and help are read-only; invalid arguments fail without writing', () => application((cwd, cli) => {
    assert.match(cli('--print').stdout, /## RiftJS/);
    assert.match(cli('--help').stdout, /Usage: riftjs-agent-init/);
    for (const args of [['--unknown'], ['--file'], ['--file', '--print']]) {
        const result = cli(...args);
        assert.equal(result.status, 1);
        assert.match(result.stderr, /Unknown or incomplete argument/);
    }
    assert.deepEqual(readdirSync(cwd), []);
}));

test('incomplete marker blocks and unreadable targets are left untouched', () => application((cwd, cli) => {
    const target = join(cwd, 'AGENTS.md');
    for (const existing of ['<!-- riftjs:agent-guidance:start -->', '<!-- riftjs:agent-guidance:end -->', '<!-- riftjs:agent-guidance:end -->\n<!-- riftjs:agent-guidance:start -->']) {
        writeFileSync(target, existing);
        const result = cli();
        assert.equal(result.status, 1);
        assert.match(result.stderr, /Incomplete RiftJS guidance/);
        assert.equal(readFileSync(target, 'utf8'), existing);
    }
    assert.equal(cli('--file', '.').status, 1);
    assert.equal(cli('--file', 'missing/AGENTS.md').status, 1);
}));
