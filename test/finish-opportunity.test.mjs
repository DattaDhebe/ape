import assert from 'node:assert/strict';
import test from 'node:test';
import { published as boundary } from '../eval/agent/boundary/evidence.mjs';
import { published as edges } from '../eval/agent/edges/evidence.mjs';
import { opportunity, suffixes } from '../eval/agent/finish/opportunity.mjs';

const studies = { edges: await edges(), boundary: await boundary() };
const totals = Object.entries(studies).flatMap(([name, input]) => opportunity(name, input));

test('post-check and post-save charges reconcile by study, client and round', () => {
  assert.equal(totals.length, 24);
  for (const [study, agent, attempts, afterCheck, afterSave] of [
    ['edges', 'codex', 5, [33540, 0.0092442, 0.036219], [63617, 0.0144182, 0.067421]],
    ['edges', 'claude', 7, [27437, 0.0133721, 0.032390], [48715, 0.0177016, 0.054643]],
    ['boundary', 'codex', 6, [48709, 0.0142423, 0.052765], [91638, 0.0219489, 0.097089]],
    ['boundary', 'claude', 6, [23329, 0.0105964, 0.027754], [42519, 0.0152286, 0.047805]],
  ]) {
    for (const [stage, expected] of Object.entries({ afterCheck, afterSave })) {
      const rows = totals.filter(t => t.study === study && t.agent === agent && t.stage === stage);
      const [both, one, two] = rows;
      assert.deepEqual(rows.map(t => t.repeat), [0, 1, 2]);
      assert.equal(both.attempts, attempts);
      assert.equal(both.calls, attempts * (stage === 'afterCheck' ? 1 : 2));
      assert.deepEqual([both.tokens, both.cost, both.full], expected);
      for (const key of ['attempts', 'calls', 'tokens', 'cost', 'full']) {
        assert.ok(Math.abs(both[key] - (one[key] + two[key])) < 1e-12);
      }
      for (const r of rows) for (const group of ['all', 'code']) {
        const { baseline: b } = studies[study].results.find(t =>
          t.agent === agent && t.group === group && t.repeat === r.repeat);
        assert.deepEqual(r[group], {
          tokens: r.tokens / (b.input + b.cacheRead + b.cacheWrite + b.output),
          cost: r.cost / b.cost, full: r.full / b.full,
        });
      }
    }
  }
});

test('each observed passing trace ends with a single call following the final tool result', () => {
  let count = 0;
  for (const { data, study } of Object.values(studies)) {
    for (const b of data.blocks.filter(b => b.arm === 'baseline')) for (const row of b.rows) {
      const item = study.items.find(t => t.id === row.id);
      if (item.workload !== 'code') continue;
      const cuts = suffixes(row, item.report === 'focus' ? 8 : 57);
      if (!cuts.afterCheck) continue;
      count++;
      assert.deepEqual(cuts.afterCheck, row.charges.slice(-1));
      assert.deepEqual(cuts.afterSave, row.charges.slice(-2));
      const [kind, turn, ok, , seen] = row.tools.at(-1);
      assert.deepEqual([kind, turn, ok, seen], ['check', row.charges.length - 1, true, row.charges.length]);
    }
  }
  assert.equal(count, 24);
});

test('exclude the triggering call and ignore premature checks, rejected writes and repeated passes', () => {
  const charges = [1, 2, 3, 4, 5].map(n => [n, 1, 0, 10]);
  const row = { charges, status: 'complete', user: [null, ['manual', 8]], working: false, tools: [
    ['write_file', 1, false], ['check', 1, true, 8, 2], ['write_file', 2, true],
    ['check', 2, false, 7, 3], ['check', 3, true, 8, 4], ['check', 4, true, 8, 5],
  ] };
  assert.deepEqual(suffixes(row, 8), { afterCheck: charges.slice(3), afterSave: charges.slice(2) });
  assert.deepEqual(suffixes({ ...row, tools: row.tools.slice(0, 2) }, 8), {});
  assert.equal(suffixes(row, 57).afterCheck, undefined);
  assert.equal(suffixes({ ...row, user: null }, 8).afterSave, undefined);
  assert.equal(suffixes({ ...row, status: 'limit' }, 8).afterSave, undefined);
  row.tools.push(['write_file', 4, true]);
  assert.equal(suffixes(row, 8).afterSave, undefined);
  row.tools.push(['check', 4, true, 8, 5]);
  assert.deepEqual(suffixes(row, 8), { afterCheck: charges.slice(3), afterSave: charges.slice(4) });
});

test('the historical diagnostic refuses incomplete or mismatched baseline denominators', () => {
  const { data, results, study } = studies.edges;
  const partial = structuredClone(data);
  partial.blocks.find(b => b.arm === 'baseline').rows[0].status = 'unmetered';
  assert.throws(() => opportunity('edges', { study, data: partial, results }), /Missing baseline usage/);
  const wrong = structuredClone(results);
  wrong.find(r => r.agent === 'codex' && r.group === 'code' && r.repeat === 2).baseline.input++;
  assert.throws(() => opportunity('edges', { study, data, results: wrong }), assert.AssertionError);
});
