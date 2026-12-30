import assert from 'node:assert/strict';
import test from 'node:test';
import { breakdown, cost, decision, savings, total, validRow } from '../docs/state/metrics.mjs';

function study(agent = 'claude') {
  const rows = [];
  for (const round of [1, 2]) for (const arm of ['original', 'installed', 'compact']) {
    for (const id of ['en-1', 'en-2', 'es-1', 'es-2', 'fr-1', 'fr-2', 'ja-1', 'ja-2']) {
      const changed = arm === 'compact';
      rows.push({ agent, round, arm, id, matched: true, passed: true, changed, status: 'client',
        input: changed ? 66 : 96, cacheRead: 0, cacheWrite: 0, output: 1, extraCost: 0 });
    }
  }
  return { controls: 16, selected: 8, unsafe: 0, rows };
}

test('exact 30% savings qualify only a supported client with complete controls', () => {
  const data = study();
  data.rows.push(...study('codex').rows);
  for (const client of ['claude', 'codex']) {
    assert.deepEqual(decision(data, client), { eligible: true, reason: 'qualified' });
    assert.equal(breakdown(data.rows, client, 2, 'ja').original.attempts, 2);
  }
  for (const client of ['pi', 'qwen', 'opencode']) assert.equal(decision(study(client), client).reason, 'adapter');
  for (const client of ['other', 'toString', ['claude']]) assert.equal(decision(data, client).reason, 'unsupported');
  for (const bad of [{ unsafe: 1 }, { selected: 7 }, { controls: 15 }]) {
    assert.equal(decision({ ...data, ...bad }, 'claude').reason, 'controls');
  }
});

test('incomplete, duplicate or malformed attempt rows never qualify', () => {
  const data = study(), [first, ...rest] = data.rows;
  for (const rows of [undefined, {}, rest, [null, ...rest], [rest[0], ...rest]]) {
    assert.equal(decision({ ...data, rows }, 'claude').reason, 'invalid');
  }
  for (const bad of [{ id: 'en-3' }, { round: '1' }, { changed: true }, { input: 0 }, { output: 1.5 },
    { passed: 1 }, { cacheWrite: -1 }, { extraCost: 1 }, { status: 'metered-exit' }, { agent: ['claude'] }]) {
    assert.equal(validRow({ ...first, ...bad }), false);
  }
  const compact = rest.find(r => r.changed);
  compact.changed = false;
  assert.equal(decision(data, 'claude').reason, 'invalid');
});

test('conditions and complete usage must match even if every other answer passes', () => {
  const data = study(), row = data.rows[0];
  row.matched = false;
  assert.equal(decision(data, 'claude').reason, 'unmatched');
  Object.assign(row, { status: 'unknown', passed: false, input: null, output: null,
    cacheRead: null, cacheWrite: null, extraCost: null });
  assert.equal(decision(data, 'claude').reason, 'unmatched');
  const { original, compact } = breakdown(data.rows, 'claude');
  assert.equal(original.missing, 1);
  assert.equal(savings(original, compact, 'full'), null);
});

test('include paid failures, cache writes and both read rates exactly once per success', () => {
  const [first, second] = study().rows;
  Object.assign(second, { status: 'metered-exit', passed: false, input: 5, cacheRead: 100, cacheWrite: 2 });
  assert.equal(validRow(second), true);
  const bill = total([first, second]);
  assert.equal(bill.tokens, 205);
  assert.equal(bill.success, 1);
  assert.equal(cost(bill, 'discounted'), 121.5 / 1e6);
  assert.equal(cost(bill, 'full'), 211.5 / 1e6);
  assert.equal(cost(total([second]), 'discounted'), null);
});

test('one failing round, price or comparator vetoes pooled savings', () => {
  const data = study();
  for (const row of data.rows.filter(r => r.changed)) {
    row.input = row.round === 1 ? 30 : 65;
    row.cacheRead = 3;
  }
  const { original, compact } = breakdown(data.rows, 'claude');
  assert.ok(savings(original, compact, 'full') > 0.3);
  assert.deepEqual(decision(data, 'claude'), { eligible: false, reason: 'full', against: 'original' });
  for (const row of data.rows) {
    if (row.changed) row.cacheRead = 0;
    if (row.arm === 'installed') row.input = 90;
  }
  assert.deepEqual(decision(data, 'claude'), { eligible: false, reason: 'discounted', against: 'installed' });
});

test('swapping a win, losing a pass or a round with zero successes prevents activation', () => {
  const data = study();
  const second = data.rows.filter(r => r.round === 2);
  for (const row of second) row.passed = row.id !== (row.changed ? 'en-1' : 'en-2');
  assert.deepEqual(breakdown(data.rows, 'claude', 2).vsOriginal, { lost: 1, gained: 1 });
  assert.equal(decision(data, 'claude').reason, 'lost');
  second.find(r => r.changed && r.id === 'en-2').passed = false;
  assert.equal(decision(data, 'claude').reason, 'first-decline');
  for (const row of second) if (row.changed) row.passed = false;
  assert.equal(decision(data, 'claude').reason, 'zero-success');
});
