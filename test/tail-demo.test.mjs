import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { published } from '../eval/agent/tail/run.mjs';
import { build, serialize } from '../scripts/export-tail.mjs';
import demo from '../docs/tail/app.js';
import tail from '../docs/tail/check.js';

const read = path => readFile(new URL('../docs/' + path, import.meta.url), 'utf8');
const { study, data: evidence, results } = await published();
const data = await build();

test('the generated page contains only public measurements and four public examples', async () => {
  const script = (await read('tail/data.js')).replaceAll('\r\n', '\n');
  assert.equal(script, serialize(data));
  const { pairs, examples, ...metadata } = data;
  assert.deepEqual(metadata, { rates: study.plan.rates, screen: study.screen, qualified: { codex: false, claude: false } });
  assert.equal(pairs.length, 64);
  const tasks = ['code-01', 'writing-02', 'extraction-03'].map(id => study.items.find(t => t.id === id));
  assert.deepEqual(examples, [...tasks, study.controls[0]].map(t => ({ request: t.request, expected: t.workload ?? null })));
  assert.deepEqual(examples.map(e => tail.select(e.request)), ['code', 'writing', 'extraction', 'code']);
});

test('the shared browser view matches all 30 results at both cache prices', async () => {
  const window = {};
  runInNewContext(await read('validated/app.js'), { window });
  const { compare, renderComparison } = window.apeComparison;
  assert.equal(typeof renderComparison, 'function');
  assert.equal(results.length, 30);
  for (const { agent, workload, repeat, baseline, optimized, gained, lost } of results) {
    for (const cache of ['10', '100']) {
      const view = compare(data, { agent, workload, repeat: String(repeat), cache });
      assert.deepEqual([view.gained, view.lost, view.selected], [gained, lost, optimized.selected]);
      for (const [shown, recorded] of [[view.before, baseline], [view.after, optimized]]) {
        for (const key of ['attempts', 'first', 'success', 'calls', 'tokens', 'input', 'cacheRead']) {
          assert.equal(shown[key], recorded[key]);
        }
        assert.equal(shown.spend, cache === '10' ? recorded.spend : recorded.fullSpend);
        assert.equal(shown.costPerSuccess, cache === '10' ? recorded.costPerSuccess : recorded.fullCostPerSuccess);
      }
    }
  }
});

test('every pair preserves the call order and cache transition within its round', () => {
  for (const { agent, repeat, schedule } of study.blocks.filter(b => b.arm === 'optimized')) {
    const pairs = data.pairs.filter(p => p.agent === agent && p.repeat === repeat).sort((a, b) => a.position - b.position);
    assert.equal(pairs.length, schedule.length);
    for (const [i, pair] of pairs.entries()) {
      const { id, workload, language, request } = schedule[i];
      const selected = !!tail.select(request);
      const transition = i === 0 ? 'cold' : selected === pairs[i - 1].selected ? 'same' : 'switch';
      const { before, after, ...fields } = pair;
      assert.deepEqual(fields, { agent, repeat, id, workload, language, selected, position: i + 1, transition });
      for (const [arm, row] of [['baseline', before], ['optimized', after]]) {
        const source = evidence.rows.find(r => r.agent === agent && r.repeat === repeat && r.arm === arm && r.id === id);
        const [{ input, output, cacheRead, cacheWrite, extraCost }] = source.calls;
        assert.deepEqual(row, { first: source.first, success: source.success, calls: 1,
          input, output, cacheRead, cacheWrite, extraCost });
      }
    }
  }
});

test('transition totals group fresh input across both rounds for each agent', () => {
  for (const [agent, totals] of [
    ['codex', [[11014, 4047], [2266, 2487], [2504, 13374]]],
    ['claude', [[3477, 1704], [24062, 15203], [27413, 20339]]],
  ]) {
    const groups = demo.groups(data.pairs.filter(p => p.agent === agent));
    assert.deepEqual(groups.map(g => [g.key, g.count]), [['cold', 2], ['same', 14], ['switch', 16]]);
    assert.deepEqual(groups.map(g => [g.before, g.after]), totals);
  }
});
