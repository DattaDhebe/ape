import assert from 'node:assert/strict';
import test from 'node:test';
import { studyPage } from './reporter-page.mjs';
import { details } from '../eval/agent/readback/breakdown.mjs';

// Hand-counted synthetic sessions, independent of the measured evidence.
const read = { tool: 'read_file', ok: true, at: 1 };
const save = { tool: 'write_file', ok: true, at: 2 };
const initial = { tool: 'check', via: 'read', ok: false, received: true, receivedAt: 2, passes: 7, bytes: 42 };
const after = { tool: 'check', via: 'save', ok: true, received: true, receivedAt: 3, passes: 8, bytes: 57 };
const working = tools => ({ id: 'suite-code-01', status: 'complete', executable: true, tools });

test('late receipts still count toward consumption, and working repairs have disjoint outcomes', () => {
  const rows = [
    working([read, initial, save, after]),
    working([read, { ...initial, receivedAt: 3 }, save, after]),
    working([read, initial, save]),
    working([read, save]),
    { ...working([read, initial, save, after]), status: 'limit' },
    { ...working([read, initial, save, after]), publicPassed: true, executable: false },
    { id: 'suite-code-01', status: 'unmetered' },
  ];
  assert.deepEqual(details(rows), { delivered: 9, failed: 5, lines: 67,
    reportBytes: 438, sessions: 5, finishedWorking: 4, missedStart: 2, missedEnd: 1, verified: 1, publicOnly: 1,
    multiple: 0, multiplePassed: 0, multipleLimits: 0, multipleCalls: 0, ambiguousSaves: 0 });
});

function synthetic() {
  function row(repeat) {
    const n = repeat ? 1 : 2;
    function counts(auto) {
      const first = n * (auto ? 4 : 2);
      const part = { attempts: 3 * n, first: first / 2 };
      const split = { beforeAndAfter: part, afterOnly: part, named: part, unnamed: part };
      return {
        attempts: n * 6, first, success: first, split, unknownCalls: 0, calls: n * 24, requested: n * 4,
        checks: n * (auto ? 12 : 4), sessions: n * 4, delivered: n * (auto ? 10 : 4),
        failed: n * 2, reportBytes: n * 300, bytes: n * 700, input: n * 2000, cacheRead: 0,
        cacheWrite: 0, output: n * 1000, executable: n * 5, before: n, after: first,
        variableCost: n * 0.006, costPerSuccess: n * 0.006 / first, statuses: { exit: 0, limit: n },
        finishedWorking: n * 4, verified: first, missedStart: auto ? 0 : n, missedEnd: auto ? 0 : n,
        multiple: n, multiplePassed: 0, multipleLimits: n, multipleCalls: 8 * n, ambiguousSaves: auto ? n * 2 : 0,
        publicOnly: 0, late: 0, manual: n * 4, attached: auto ? n * 8 : 0, seen: auto ? n * 6 : 0,
        prior: auto ? n * 2 : 0, post: auto ? n * 4 : 0, extra: 0, repeated: 0,
        strict: n * 2, ready: n * 4, setup: 0, extraCost: 0,
      };
    }
    return { repeat, baseline: counts(false), optimized: counts(true), lost: 0, gained: 2 * n,
      savings: 0.5, meetsTarget: true, inconclusive: false, reasons: [] };
  }
  const group = { ...row(), byRepeat: [row(1), row(2)] };
  const band = { codex: { code: group } };
  return { results: { observed: band, cold: band } };
}

const page = readbackReport => studyPage('readback', { readbackReport, pairedReport: synthetic() });

test('the fee comparison replaces a custom test fee exactly once and keeps the selected model fee', () => {
  const data = synthetic();
  const original = structuredClone(data);
  const ui = page(data);
  assert.ok(ui.fallback.hidden && !ui.results.hidden && !ui['readback-comparison'].hidden);
  assert.deepEqual(ui['readback-prices'].active(), ['$0']);
  assert.deepEqual(ui['readback-prices'].values()['$0'], ['$0.003000', '$0.001500', '50.0%']);
  assert.deepEqual(ui['readback-prices'].values()['$0.001'], ['$0.005000', '$0.004500', '10.0%']);
  assert.deepEqual(ui['readback-repairs'].values()['Missed early verification'], ['2', '0']);
  assert.deepEqual(ui.summary.values()['Manual-only passes'], ['4/12', '4/12']);
  ui['rate-checks'].value = '0.002';
  ui['rate-calls'].value = '0.00025';
  ui.price.value = 'custom';
  ui.price.change();
  assert.deepEqual(ui['readback-prices'].active(), ['$0.002']);
  assert.deepEqual(ui['readback-prices'].values()['$0.002'], ['$0.010000', '$0.009000', '10.0%']);
  assert.deepEqual(ui['readback-prices'].values()['$0.001'], ['$0.008000', '$0.006000', '25.0%']);
  assert.deepEqual(ui.summary.values()['Estimated cost per pass'], ['$0.010000', '$0.009000']);
  ui['rate-checks'].value = '-1';
  ui['rate-checks'].input();
  assert.ok(ui.results.hidden && !ui['rate-warning'].hidden);
  assert.deepEqual(data, original);
});

test('missing or contradictory evidence cannot fall back to a different study', () => {
  assert.ok(page().results.hidden);
  for (const corrupt of [
    g => { g.lost++; },
    g => { g.optimized.missedEnd++; },
    g => { g.optimized.prior++; },
    g => { g.optimized.multiplePassed++; },
    g => { g.optimized.ambiguousSaves++; },
    g => { g.baseline.attached++; },
    g => { delete g.byRepeat[1].optimized.late; },
  ]) {
    const data = synthetic();
    corrupt(data.results.observed.codex.code);
    const ui = page(data);
    assert.ok(ui.results.hidden && !ui.fallback.hidden);
  }
});
