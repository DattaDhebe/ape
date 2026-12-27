import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { history } from '../savings/history.mjs';
import { meter, reuseMeter } from '../savings/meter.mjs';
import { dashboard } from '../savings/dashboard.mjs';
import { summarize } from '../savings/periods.mjs';
import view from '../docs/savings/app.js';

const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
const cli = fileURLToPath(new URL('../' + manifest.bin.ape, import.meta.url));
const usage = { input: 1000, output: 50, cacheRead: 0, cacheWrite: 0, extraCost: 0 };
function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'ape-usage-'));
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 3 }));
  const cwd = join(home, 'private-project');
  mkdirSync(cwd);
  const options = { cwd, windowsHide: true, encoding: 'utf8', env: { ...process.env, USERPROFILE: home, HOME: home } };
  assert.equal(execFileSync(process.execPath, ['-p', 'require("node:os").homedir()'], options).trim(), home);
  function run(args, input, status = 0) {
    const result = spawnSync(process.execPath, [cli, ...args], { ...options, input });
    assert.equal(result.status, status, result.stderr);
    return result;
  }
  return { home, cwd, options, run, store: history({ home, cwd }) };
}

test('package CLI isolates projects, preserves bytes and leaves history off until enabled', t => {
  const { home, cwd, run, store } = fixture(t);
  const stream = JSON.stringify({ ...usage, prompt: 'PRIVATE 文字', answer: 'PRIVATE TEXT' }) + '\r\n';
  const send = () => run(['savings', '--from', 'usage'], stream);
  const first = send();
  assert.equal(first.stdout, stream);
  assert.match(first.stderr, /This session.*1,050 tokens used/);
  assert.deepEqual(readdirSync(home), ['private-project']);
  run(['savings', 'enable', '--rates', '10,4,0.1,1.25']);
  assert.match(send().stderr, /This month.*0\.01020000/);
  const next = JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 2500,
    cached_input_tokens: 2000, output_tokens: 50 } }) + '\n';
  assert.equal(run(['savings', '--from', 'codex'], next).stdout, next);
  const summary = JSON.parse(run(['savings', '--json']).stdout);
  assert.equal(summary.periods.session.events, 1);
  assert.equal(summary.periods.session.tokens, 2550);
  assert.equal(summary.periods.week.tokens, 3600);
  assert.equal(summary.periods.month.cacheSavings, 0.0198);
  assert.equal(summary.periods.month.apeSavings, null);
  assert.equal(history({ cwd: home, home }).report().periods.month.events, 0);
  assert.deepEqual(readdirSync(cwd), []);
  const dir = join(home, '.ape', 'savings-v1');
  const leaf = join(dir, readdirSync(dir)[0]);
  for (const file of readdirSync(leaf)) {
    assert.doesNotMatch(readFileSync(join(leaf, file), 'utf8'), /PRIVATE|文字|private-project|prompt|answer/);
  }
  run(['savings', 'disable']);
  assert.equal(send().stdout, stream);
  assert.equal(store.report().periods.month.events, 2);
  run(['savings', 'enable']);
  assert.equal(store.config().rates.input, 10);
  run(['savings', 'clear'], '', 2);
  assert.equal(store.report().periods.month.events, 2);
  run(['savings', 'clear', '--yes']);
  assert.equal(store.report().periods.month.events, 0);
  assert.equal(store.config().enabled, true);
});

test('approved JSON lookup is counted without inventing a saved price', t => {
  const { cwd, options, run, store } = fixture(t);
  execFileSync('git', ['init', '--quiet'], options);
  writeFileSync(join(cwd, 'package.json'), '{"name":"test","version":"1"}');
  store.configure(true);
  const input = 'Return name and version from package.json as JSON.';
  const result = run(['fields', '--file', 'package.json', '--yes'], input);
  assert.equal(result.stdout, '{"name":"test","version":"1"}\n');
  assert.match(result.stderr, /This week.*savings unknown.*1 local/);
  assert.equal(store.report().periods.month.apeSavings, null);
  assert.equal(store.report().periods.session.skipped, 1);
});

test('invalid prices and mixed commands never create or erase counters', t => {
  const { run, home } = fixture(t);
  for (const args of [['enable', '--rates', '0,1,2'], ['enable','--rates','1,4,-1,0'],
    ['clear','--yes','--json'], ['enable','--yes'], ['disable','--live'], ['enable','--rates','NaN,,,'],
    ['--from','bogus'], ['--json','--json'], ['other']]) run(['savings', ...args], '', 2);
  assert.deepEqual(readdirSync(home), ['private-project']);
});

test('transient storage failure retains configured pricing and session totals and never retries', t => {
  const { store } = fixture(t);
  store.configure(true, { input: 10, output: 4, cacheRead: 0, cacheWrite: 1 });
  const log = [];
  const live = meter({ storage: store, log: s => log.push(s) });
  assert.equal(live.record('usage', usage).periods.session.spend, 0.0102);
  let writes = 0;
  store.append = () => { writes++; throw Error('PRIVATE FAILURE'); };
  assert.equal(live.record('usage', usage).periods.session.spend, 0.0204);
  assert.equal(live.record('usage', usage).periods.session.spend, 0.0306);
  assert.equal(writes, 1);
  assert.match(log.join('\n'), /may be incomplete/);
  assert.doesNotMatch(log.join('\n'), /PRIVATE FAILURE/);
});

test('only a replay authorized on an exact matching context prices the original usage', async t => {
  const { store } = fixture(t);
  store.configure(true);
  const live = reuseMeter(meter({ storage: store, log: () => {} }));
  const ask = async (name, id, reused) => live.ask({ async ask() {
    live.observe(null, id);
    return { text: 'ok', usage: reused ? null : usage, reused, keep: () => true, forget() {} };
  } }, name);
  for (let i = 0; i < 16; i++) assert.equal((await ask('task' + i, 'context' + i, false)).keep(), true);
  (await ask('task1', 'changed', false)).keep();
  const a = await ask('task0', 'context0', true);
  const { month } = store.report().periods;
  assert.equal(month.compared, 1);
  assert.equal(month.apeSavings, 0.0012);
  assert.equal(month.tokenSavings, 1050);
  a.forget();
  await ask('task0', 'context0', true);
  await ask('task1', 'old', true);
  live.clear();
  await ask('task2', 'context2', true);
  assert.equal(store.report().periods.month.compared, 1);
  assert.equal(store.report().periods.month.skipped, 4);
});

test('dashboard serves aggregate snapshots on loopback, handles refresh and isolates the public preview', async t => {
  const { store } = fixture(t);
  const { url, server } = await dashboard(store);
  t.after(() => { server.close(); server.closeAllConnections(); });
  assert.ok(view.local(new URL(url)));
  assert.equal(view.local(new URL('https://dattadhebe.github.io/ape/savings/')), false);
  assert.equal((await fetch(new URL('/summary.json', url))).status, 404);
  assert.equal((await fetch(url + 'summary.json', { headers: { origin: 'https://example.org' } })).status, 404);
  assert.equal((await fetch(url + 'summary.json', { method: 'POST' })).status, 404);
  for (const suffix of ['', 'app.js', 'style.css']) assert.equal((await fetch(url + suffix)).status, 200);
  const read = async () => {
    const response = await fetch(url + 'summary.json');
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const data = await response.json();
    assert.ok(view.valid(data));
    assert.doesNotMatch(JSON.stringify(data), /PRIVATE|private-project/);
    return data;
  };
  assert.equal((await read()).enabled, false);
  store.configure(true);
  const live = meter({ storage: store, log: () => {} });
  live.record('usage', { ...usage, text: 'PRIVATE' });
  assert.equal((await read()).periods.session.calls, 1);
  live.record('reuse', usage);
  assert.equal((await read()).periods.month.tokenSavings, 1050);
  assert.equal(view.valid({}), false);
  assert.equal(view.valid(view.example), true);
});

test('recorded example matches the two measured local use and replay pairs', () => {
  const now = new Date(2026, 11, 27, 12).getTime();
  const events = [5458, 1690].flatMap((input, i) => ['usage', 'reuse'].flatMap((kind, j) => {
    const tag = { at: now, session: String(i), task: j + 1, attempt: 1 };
    return [{ ...tag, kind, usage: { ...usage, input, output: 3 } }, { ...tag, kind: 'pass' }];
  }));
  assert.deepEqual(summarize(events, { now }).periods, view.example.periods);
});
