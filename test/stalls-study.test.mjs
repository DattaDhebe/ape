import test from 'node:test';
import assert from 'node:assert/strict';
import { readText, sha256 } from '../eval/run.mjs';
import { screen } from '../eval/agent/stalls/screen.mjs';
import { ceiling, opportunity } from '../eval/agent/stalls/opportunity.mjs';
import { exportStalls, firstCycle } from '../scripts/export-stalls.mjs';

const read = file => readText(new URL('../' + file, import.meta.url));

test('the independent panel keeps both missed stalls and productive retries', async () => {
  // Only the practice tool changed after the screen. Pin its one-line
  // portability fix and verify all scored sources against the original plan.
  const host = 'examples/retry-host.mjs';
  const original = '1d528ffa8787f9723f8dcf819784d6aae2886839988ab1eb86a6e3cc179cdfc5';
  const hostHash = 'e899ea8ba6ba1b5b97434abb701357ca40f043013286bc5e1c1df446249b9586';
  assert.equal(sha256((await read(host)).replace("argv0: 'node', env,", 'env,')), original);
  assert.equal(sha256((await read('eval/agent/stalls/plan.json')).replace(hostHash, original)),
    '96c04b72919113be0087c7bef8563102eb7fe5ff8fc16980ab57ab5f7751bc56');
  const { prior, current, rows } = await screen();
  assert.deepEqual(prior, { detected: 2, missed: 22, alarms: 1, quiet: 35, passed: false });
  assert.deepEqual(current, { detected: 4, missed: 20, alarms: 1, quiet: 35, passed: false });
  assert.deepEqual(rows.filter(r => !r.stalled && r.current), [
    { id: 'control-31', stalled: false, prior: 3, current: 3 },
  ]);
  const events = JSON.parse(await read('eval/agent/stalls/controls.json'))[30].events;
  assert.deepEqual(events.map(e => e.exit), [1, 1, 1, 0]);
  assert.ok(events[0].message.includes('manifest.json'));
});

test('later charges exclude the call proposing the failure and include only later metered work', () => {
  const call = { input: 9, output: 5, cacheRead: 10, cacheWrite: 4, extraCost: 0 };
  const trial = { status: 'complete', pass: false, tools: [1, 2, 3].map(at => ({ at, ok: false })),
    calls: Array(5).fill(call) };
  const done = { ...trial, pass: true, calls: [call], tools: [] };
  const failed = { ...trial, calls: trial.calls.slice(0, 3) };
  const missing = { status: 'unmetered', calls: [call] };
  const rows = [trial, done, failed];
  const result = ceiling(rows, 3, false);
  assert.equal(result.spend, 9 * 35 / 1e6);
  assert.equal(result.laterSpend, 2 * 35 / 1e6);
  assert.equal(result.share, 2 / 9);
  assert.equal(result.exposed, 1);
  assert.equal(result.failed, 1);
  assert.equal(result.ceiling, 1 - 7 / 18);
  assert.equal(ceiling(rows, 1, true).laterSpend, 6 * 43 / 1e6);
  assert.equal(ceiling([trial], 3, false).ceiling, null);
  const partial = ceiling([...rows, missing], 3, false);
  assert.equal(partial.unknown, 1);
  assert.equal(partial.spend, 10 * 35 / 1e6);
  assert.equal(partial.ceiling, null);
  assert.equal(partial.share, null);
});

test('the secondary check demands repeated contiguous tool names and result lengths', () => {
  const event = (tool, bytes, ok = false) => ({ tool, bytes, ok, at: 3 });
  const a = event('check', 30), b = event('write_file', 32);
  assert.equal(firstCycle([a, a]), null);
  assert.equal(firstCycle([a, a, b]), null);
  assert.equal(firstCycle([a, a, event('check', 31)]), null);
  assert.equal(firstCycle([a, a, event('check', 30, true)]), null);
  assert.equal(firstCycle([a, a, { ...a, at: 5 }]), 5);
  assert.equal(firstCycle([a, b, a, { ...b, at: 7 }]), 7);
});

test('all seven baselines, repeats, price bands, incomplete records and controls reach the public demo', async () => {
  const script = await read('docs/reporter/stalls-data.js');
  assert.equal(script, await exportStalls());
  const { cases, warningAt } = JSON.parse(script.match(/^const stalls = (.+);$/m)[1]);
  assert.equal(warningAt, 3);
  assert.equal(Object.keys(cases).length, 7);
  const rows = await opportunity();
  assert.equal(rows.length, 7 * 2 * 4 * 3 * 2);
  let attempts = 0, unknown = 0, third = 0, cycle = 0;
  for (const row of rows) {
    const { agent, name, repeat, threshold, workload } = row;
    const r = cases[name][agent][workload][repeat];
    const selected = threshold === 3 ? r.third : r.first;
    assert.deepEqual(selected.best, [row.ceiling, row.fullCeiling]);
    assert.deepEqual(selected.share, [row.share, row.fullShare]);
    assert.equal(r.attempts, row.attempts);
    assert.equal(r.unknown, row.unknown);
    assert.ok(r.cycle.exposed <= r.third.exposed && r.third.exposed <= r.first.exposed);
    if (threshold !== 3 || repeat) continue;
    if (workload !== 'code') assert.equal(r.third.exposed, 0);
    attempts += r.attempts;
    unknown += r.unknown;
    third += r.third.exposed;
    cycle += r.cycle.exposed;
  }
  assert.deepEqual({ attempts, unknown, third, cycle }, { attempts: 504, unknown: 7, third: 16, cycle: 4 });
});
