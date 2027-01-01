import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readText } from '../eval/run.mjs';
import { primary, extra, source, protocol } from '../eval/agent/state/panel.mjs';
import { parse, validate, overview, published, files } from '../eval/agent/state/report.mjs';
import { breakdown, decision, labels } from '../docs/state/metrics.mjs';
import { release, selectState } from '../profiles/semantic-state.mjs';
import { withProject } from '../scripts/check-setup.mjs';
import { appendFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const cli = fileURLToPath(new URL('../ape-start.mjs', import.meta.url));
const run = (args, input) => spawnSync(process.execPath, [cli, 'ask', ...args], {
  encoding: 'utf8', input, windowsHide: true, timeout: 30000,
});

test('the public attempt table exactly regenerates both views, the runtime evidence and README rows', async () => {
  const result = await published();
  assert.equal(result.rows.length, 240);
  for (const [name, body] of Object.entries(await files(result))) assert.ok(await source(name) === body, name);
  const readme = await readText(new URL('../README.md', import.meta.url));
  assert.ok((await source('results.md')).includes(overview(result)));
  for (const [agent, name] of Object.entries(labels)) {
    const { original: a, compact: c } = breakdown(result.rows, agent);
    const passes = [a,c].map(t => t.first + '/' + t.attempts).join(' → ');
    const tokens = [a,c].map(t => (t.missing ? '≥ ' : '') + t.tokens.toLocaleString('en-US')).join(' → ');
    const saved = a.missing || c.missing ? 'Unknown' : (100 * (1 - c.tokens/a.tokens)).toFixed(2) + '%';
    const cost = '$' + (c.discounted / 20e6 / c.success).toFixed(7);
    assert.ok(readme.includes([name, passes, tokens, saved, cost].join(' | ')), name);
  }
  const runtime = await release();
  for (const key of Object.keys(labels)) {
    const group = breakdown(result.rows, key);
    assert.equal(group.original.attempts, 16);
    assert.equal(group.installed.attempts, 16);
    assert.equal(group.compact.attempts, 16);
    if (primary.includes(key)) assert.deepEqual(decision(runtime.data, key), decision(result, key));
    else assert.equal(decision(result, key).eligible, false);
    if (!group.matched) assert.equal(decision(result, key).eligible, false);
  }
});

test('only the frozen client, task, setup and round schedule can be reported', async () => {
  const studies = await Promise.all([protocol(primary), protocol(extra)]);
  const raw = await source('attempts.csv');
  assert.throws(() => parse(raw.replace(',false,', ',not-a-boolean,')));
  const rows = parse(raw);
  assert.throws(() => validate(studies, rows.toReversed()));
  assert.throws(() => validate(studies, rows.slice(1)));
  for (const bad of [{ id: 'zz-0' }, { input: -4 }, { changed: true }, { extraCost: 10 }]) {
    assert.throws(() => validate(studies, [{ ...rows[0], ...bad }, ...rows.slice(1)]));
  }
});

test('offline status and preview load with the public package entry and preserve data on fallback', async () => {
  const { tasks } = await protocol(primary);
  const status = run(['--state-status'], '');
  assert.equal(status.status, 0, status.stderr);
  for (const name of Object.values(labels)) assert.ok(status.stdout.includes(name));
  for (const [request, expected] of [
    [tasks[0].request + '\n', tasks[0].reduced + '\n'],
    [tasks[3].request.replaceAll('\n', '\r\n'),tasks[3].reduced.replaceAll('\n', '\r\n')],
    ['How many failures?'+tasks[0].request.slice(tasks[0].instruction.length), null],
    [tasks[0].request + '\nFAIL unknown/new.test.js\n', null],
  ]) {
    const p = run(['--state-preview'], request);
    assert.equal(p.status, 0, p.stderr);
    assert.ok(p.stdout === (expected ?? request));
    assert.match(p.stderr,/No model call/);
    assert.equal(p.stderr.includes('shop/'),false);
  }
  assert.notEqual(run(['--state-preview','--4b'],'').status, 0);
});

test('PowerShell preview preserves Japanese UTF-8 and a final CRLF', { skip: process.platform !== 'win32' }, async () => {
  const command = 'cmd.exe /d /c "node ape-start.mjs ask --state-preview < runs.txt"';
  assert.ok((await readText(new URL('../docs/tools.md', import.meta.url))).includes(command));
  const task = (await protocol(primary)).tasks.find(t => t.id === 'ja-1');
  const crlf = text => text.replaceAll('\n', '\r\n') + '\r\n';
  await withProject(async ({ cwd, options }) => {
    const entry = new URL('../ape-start.mjs', import.meta.url);
    await writeFile(join(cwd, 'ape-start.mjs'), 'import ' + JSON.stringify(entry.href));
    await writeFile(join(cwd, 'runs.txt'), crlf(task.request));
    // Set only the console output encoding for capture. Keep PowerShell's
    // default input pipeline behavior and run the published command verbatim.
    const p = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      '[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false); ' + command], {
      ...options, stdio: 'pipe', encoding: 'utf8', timeout: 30000,
    });
    assert.equal(p.status, 0, p.stderr);
    assert.equal(p.stdout, crlf(task.reduced));
    assert.match(p.stderr, /No model call/);
  });
});

test('actual project setup, local version change and additional rules cannot bypass eligibility', async () => {
  const data = await published();
  const { tasks } = await protocol(primary);
  await withProject(async ({ cwd, options }) => {
    const setup = spawnSync(process.execPath, [cli, 'setup', '--agent', 'all', '--yes', '--verify'], options);
    assert.equal(setup.status, 0);
    for (const agent of primary) {
      const turn = { cwd, agent, version: data.agents[agent], request: tasks[0].request };
      const pick = await selectState(turn);
      assert.equal(Boolean(pick), decision(data, agent).eligible);
      assert.equal(await selectState({ ...turn, version: 'other' }), null);
      assert.equal(await selectState({ ...turn, request: 'What happened earlier?\n\n'+turn.request }), null);
    }
    await appendFile(join(cwd, 'CLAUDE.md'), 'Keep all files.\n');
    for (const agent of primary) {
      assert.equal(await selectState({agent, cwd, version:data.agents[agent], request:tasks[0].request}), null);
    }
  });
});
