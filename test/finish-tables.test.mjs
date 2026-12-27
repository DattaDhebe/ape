import assert from 'node:assert/strict';
import test from 'node:test';
import { csv, markdown } from '../eval/agent/finish/tables.mjs';

// Synthetic summaries exercise the pair labels without depending on a live run.
function sample() {
  const shared = { attempts: 4, passes: 2, working: 2, observed: 0, unknown: 0, manual: 4,
    automatic: 0, finishes: 0, calls: 8, cacheRead: 300, cacheWrite: 100, output: 100 };
  const setups = {
    baseline: { ...shared, input: 2000, observed: 1, cost: 0.002555, full: 0.0028 },
    receipts: { ...shared, input: 1500, passes: 3, automatic: 2, cost: 0.002055, full: 0.0023 },
    optimized: { ...shared, input: 1000, passes: 3, automatic: 2, finishes: 1, calls: 7,
      cost: 0.001555, full: 0.0018 },
  };
  const rows = [];
  for (const [from, to] of [['baseline', 'optimized'], ['baseline', 'receipts'], ['receipts', 'optimized']]) {
    for (const agent of ['codex', 'claude']) for (const repeat of [0, 1, 2]) {
      for (const group of ['all', 'code', 'extraction', 'classification', 'writing']) {
        rows.push({ agent, from, to, group, repeat, baseline: setups[from], optimized: setups[to],
          lost: 1, gained: from === 'baseline' ? 2 : 1, lostFixes: 1, threshold: false, stretch: false });
      }
    }
  }
  return rows;
}

function parse(results) {
  const [columns, ...lines] = csv(results).trimEnd().split('\n').map(s => s.split(','));
  assert.equal(new Set(columns).size, columns.length);
  return lines.map(fields => {
    assert.equal(fields.length, columns.length);
    return Object.fromEntries(columns.map((name, i) => [name, fields[i]]));
  });
}

test('CSV identifies all 180 pairs, workloads, rounds, clients and input prices', () => {
  const results = sample();
  const rows = parse(results);
  assert.equal(rows.length, 180);
  const keys = rows.map(r => [r.agent, r.from, r.to, r.workload, r.round, r.input_price].join('/'));
  assert.equal(new Set(keys).size, 180);
  const discounted = rows[keys.indexOf('claude/receipts/optimized/code/2/discounted')];
  assert.equal(discounted.first_passes_before, '3');
  assert.equal(discounted.eventual_passes_after, '3');
  assert.equal(discounted.metered_calls_before, '8');
  assert.equal(discounted.metered_calls_after, '7');
  assert.equal(discounted.automatic_suites_before, '2');
  assert.equal(discounted.local_finishes_before, '0');
  assert.equal(discounted.local_finishes_after, '1');
  assert.equal(discounted.metered_tokens_before, '2000');
  assert.equal(discounted.metered_tokens_after, '1500');
  assert.equal(discounted.tokens_change_pct, '-25');
  assert.equal(discounted.estimated_spend_usd_before, '0.002055');
  assert.equal(discounted.estimated_usd_per_success_after, '0.0005183333');
  assert.equal(+discounted.savings_per_success_pct, +(100 * (1 - 1555 / 2055)).toFixed(10));
  const full = rows[keys.indexOf('codex/baseline/optimized/all/both/full')];
  assert.equal(full.estimated_spend_usd_before, '0.0028');
  assert.equal(full.estimated_usd_per_success_after, '0.0006');
  assert.equal(full.passes_with_both_checks_observed_before, '1');
  assert.equal(full.accuracy_change_pp, '25');
  assert.equal(full.lost_passes, '1');
  assert.equal(full.gained_passes, '2');
  assert.equal(full.lost_working_files, '1');
  assert.equal(full.gained_working_files, '1');
  assert.ok(+full.savings_per_success_pct > 50);
  assert.equal(full.meets_target, '0');
  assert.equal(full.meets_stretch, '0');
});

test('zero passes and missing charges keep known usage and omit undefined comparisons', () => {
  const results = sample();
  results[0].baseline.passes = 0;
  Object.assign(results[0].optimized, { unknown: 1, cost: null, full: null });
  for (const row of parse(results.slice(0, 1))) {
    assert.ok(+row.estimated_spend_usd_before > 0);
    assert.equal(row.missing_charges_after, '1');
    assert.equal(row.metered_tokens_after, '1500');
    for (const field of ['estimated_usd_per_success_before', 'estimated_usd_per_success_after',
      'estimated_spend_usd_after', 'tokens_change_pct', 'spend_change_pct', 'savings_per_success_pct']) {
      assert.equal(row[field], '');
    }
  }
  const text = markdown(results);
  assert.ok(text.includes('| Metered tokens | 2,500 | 2,000 | ≥1,500 |'));
  assert.ok(text.includes('| Cost per success | No passes | $0.000685 | Unknown |'));
});

test('Markdown aligns the three pooled setups for each agent independently of pair order', () => {
  const results = sample().reverse();
  const text = markdown(results);
  assert.equal(text.match(/^### (Codex|Claude Code)$/gm).length, 2);
  assert.equal(text.match(/^\| First passes /gm).length, 2);
  assert.ok(text.includes('| First passes | 2/4 (50.0%) | 3/4 (75.0%) | 3/4 (75.0%) |'));
  assert.ok(text.includes('| Local replies | 0 | 0 | 1 |'));
  assert.ok(text.includes('| Estimated spend | $0.002555 | $0.002055 | $0.001555 |'));
  assert.ok(text.includes('| Cost per success at full input price | $0.001400 | $0.000767 | $0.000600 |'));
  const row = results.find(r => r.group === 'all' && !r.repeat && r.from === 'receipts');
  row.optimized = { ...row.optimized, input: 999 };
  assert.throws(() => markdown(results), assert.AssertionError);
});
