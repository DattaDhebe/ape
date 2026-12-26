import assert from 'node:assert/strict';
import test from 'node:test';
import { published } from '../eval/agent/integrated/evidence.mjs';
import { savings, verify } from '../eval/agent/integrated/report.mjs';
import { sensitivity } from '../eval/agent/integrated/sensitivity.mjs';

const input = await published();
const { study, data, results, routed } = input;
const summary = agent => results.find(t => t.agent === agent && t.group === 'all' && !t.repeat);
const rows = data.blocks.flatMap(b => b.rows);

test('all 160 first attempts and every metered turn reconcile across clients, workloads and rounds', () => {
  assert.equal(study.items.length, 20);
  assert.equal(rows.length, 160);
  assert.equal(results.length, 30);
  assert.equal(routed.size, 1);
  assert.equal(rows.filter(t => t.status === 'local').length, 4);
  for (const agent of ['codex', 'claude']) {
    for (const arm of ['baseline', 'optimized']) {
      const both = summary(agent)[arm];
      const attempts = data.blocks.filter(b => b.agent === agent && b.arm === arm).flatMap(b => b.rows);
      assert.equal(both.attempts, 40);
      assert.equal(both.local, arm === 'baseline' ? 0 : 2);
      assert.equal(both.automatic, attempts.reduce((n, t) => n + (t.host?.length ?? 0), 0));
      const calls = attempts.flatMap(t => t.charges);
      assert.equal(calls.length, both.calls);
      for (const [i, key] of ['input', 'cacheRead', 'cacheWrite', 'output'].entries()) {
        assert.equal(both[key], calls.reduce((n, t) => n + t[i], 0));
      }
      for (const key of ['attempts', 'passes', 'observed', 'working', 'local', 'manual', 'automatic',
        'calls', 'unknown', 'input', 'cacheRead', 'cacheWrite', 'output']) {
        for (const repeats of [true, false]) {
          const parts = results.filter(r => r.agent === agent && (repeats ?
            r.group === 'all' && r.repeat : r.group !== 'all' && !r.repeat));
          assert.equal(both[key], parts.reduce((n, r) => n + r[arm][key], 0));
        }
      }
    }
  }
});

test('no review content, private paths or charges for local deliveries may enter the public record', () => {
  const reject = change => {
    const copy = structuredClone(data);
    change(copy.blocks.flatMap(b => b.rows));
    assert.throws(() => verify(study, copy, routed));
  };
  reject(rows => { rows.find(r => r.status === 'local').charges.push([1, 0, 0, 1]); });
  reject(rows => { rows[0].reply = 'private'; });
  reject(rows => { rows.find(r => r.host?.length).host[0].push('file'); });
  reject(rows => { rows.find(r => r.status === 'unmetered').problem = 'details'; });
});

test('drop each whole task once, preserve the full evidence and never recover missing prices by omission', () => {
  const snapshot = structuredClone(data);
  for (const { agent, trials } of sensitivity(input)) {
    assert.equal(trials.length, 20);
    assert.equal(new Set(trials.map(t => t.id)).size, 20);
    assert.equal(trials.filter(t => t.local).length, 1);
    for (const row of trials) {
      if (agent === 'claude') {
        assert.equal(row.cost, null);
        assert.equal(row.full, null);
        assert.equal(row.tokens, null);
      } else {
        assert.ok(row.tokens.every(Number.isSafeInteger));
        assert.ok(row.passes.every(v => v > 0 && v <= 38));
        assert.ok(Number.isFinite(row.cost) && Number.isFinite(row.full));
      }
    }
  }
  assert.deepEqual(data, snapshot);
});

test('the sole local task accounts for the extraction gains and changes the sign of overall savings', () => {
  const codex = summary('codex');
  assert.deepEqual([codex.baseline.passes, codex.optimized.passes, codex.lost, codex.gained], [11, 11, 5, 5]);
  assert.deepEqual(results.filter(t => !t.repeat && t.threshold).map(t => [t.agent, t.group]),
    [['codex', 'extraction']]);
  const omitted = sensitivity(input).find(t => t.agent === 'codex').trials.find(t => t.local);
  assert.deepEqual(omitted.passes, [11, 9]);
  assert.deepEqual(omitted.tokens, [577776, 568462]);
  for (const price of ['cost', 'full']) {
    assert.ok(omitted[price] < 0 && savings(codex, price) > 0);
  }
  for (const { agent, arm, rows } of data.blocks) {
    const direct = rows.find(t => routed.has(t.id));
    if (arm === 'optimized') assert.equal(direct.status, 'local');
    else {
      assert.ok(direct.source);
      assert.equal(direct.exact, agent === 'claude');
    }
  }
});

test('unpriced failures disqualify the client even where a subset has complete usage', () => {
  const claude = summary('claude');
  assert.ok(results.filter(r => r.agent === 'claude').every(r => !r.threshold && !r.stretch));
  assert.equal(claude.optimized.unknown, 1);
  assert.equal(claude.optimized.cost, null);
  assert.equal(claude.optimized.full, null);
  assert.equal(savings(claude, 'cost'), null);
  assert.equal(savings(claude, 'full'), null);
  assert.equal(rows.find(r => r.status === 'unmetered').problem, 'tool-json');
});
