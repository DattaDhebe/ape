import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { constraintFiles } from '../scripts/export-constraints.mjs';
import { published, perSuccess, saving } from '../eval/agent/constrained/report.mjs';
import { summary } from '../eval/agent/constrained/summary.mjs';
import { source } from '../eval/agent/constrained/run.mjs';
import view from '../docs/languages/constraints.js';

const page = async name => (await readFile(new URL('../docs/languages/' + name, import.meta.url), 'utf8')).replaceAll('\r\n', '\n');

test('both-task view matches README totals, keeps targets separate and never counts a repeat twice', async () => {
  const rows = await published();
  for (const agent of ['codex', 'claude']) {
    const pool = view.select(rows, agent, 'all', 0);
    for (const repeat of [0, 1, 2]) {
      const selected = view.select(rows, agent, 'all', repeat);
      assert.equal(selected.length, 6);
      for (const row of selected) {
        const tasks = rows.filter(r => r.agent === agent && r.repeat === repeat && r.language === row.language);
        assert.equal(row.qualified, tasks.filter(r => r.target).length);
        assert.equal(row.baseline.attempts, repeat ? 10 : 20);
        assert.equal(row.optimized.passes - row.baseline.passes, row.gained - row.lost);
        assert.equal(row.lost, tasks[0].lost + tasks[1].lost);
        assert.equal(row.target, undefined);
        for (const price of ['discounted', 'full']) {
          const overview = pool.find(r => r.language === row.language);
          const result = view.describe(row, price, overview);
          assert.equal(result.decision, overview.qualified + ' of 2 tasks met the 30% target');
        }
      }
    }
    const report = view.overall(pool, 'discounted').map(r => r[1]);
    assert.deepEqual(report, agent === 'codex'
      ? ['59/120 → 70/120', '599,694 → 597,383', '$0.104360 → $0.095116', '$0.001769 → $0.001359']
      : ['64/120 → 66/120', '206,092 → 205,191', '$0.094929 → $0.091325', '$0.001483 → $0.001384']);
  }
  const partial = view.select(rows.filter(r => r.task === 'classification'), 'codex', 'all', 0);
  assert.deepEqual(view.overall(partial, 'discounted'), []);
});

test('all 240 matched pairs have identical metered input and cache counts', async () => {
  const data = JSON.parse(await source('evidence.json'));
  const pairs = new Map();
  for (const { agent, repeat, arm, trials } of data) {
    for (const { task, language, id, charge } of trials) {
      const key = [agent, repeat, task, language, id].join('/');
      const pair = pairs.get(key) ?? {};
      assert.ok(!pair[arm], key);
      pair[arm] = [charge.input, charge.cacheRead, charge.cacheWrite];
      pairs.set(key, pair);
    }
  }
  assert.equal(pairs.size, 240);
  for (const [key, pair] of pairs) assert.deepEqual(pair.baseline, pair.optimized, key);
});

test('native output comparison reproduces the download, offline script and 144 filtered comparisons', async () => {
  const rows = await published();
  assert.ok((await source('README.md')).includes(summary(rows)));
  const files = await constraintFiles();
  for (const [file, text] of files) assert.equal(text, await page(file));
  const script = await page('constraints-data.js');
  assert.deepEqual(JSON.parse(script.slice(script.indexOf('['), -2)), rows);
  assert.doesNotMatch(script, /"(?:prompt|message|answer|expected|request|content|path|id|instructions)"\s*:/);
  const lines = (await page('constraints.csv')).trimEnd().split('\n');
  const keys = lines.shift().split(',');
  assert.equal(lines.length, 144);
  for (const row of rows) for (const price of ['discounted', 'full']) {
    const parts = lines.shift().split(',');
    assert.equal(keys.length, parts.length);
    const entry = Object.fromEntries(keys.map((key, i) => [key, parts[i]]));
    const pool = rows.find(r => r.language === row.language && r.agent === row.agent && r.task === row.task && !r.repeat);
    const report = view.describe(row, price, pool);
    assert.deepEqual([entry.agent, entry.language, entry.task, entry.repeat, entry.price],
      [row.agent, row.language, row.task, String(row.repeat || 'both'), price]);
    assert.equal(entry.target, String(Number(pool.target)));
    const value = saving(row, price);
    if (value === null) assert.equal(entry.savings_pct, '');
    else assert.ok(Math.abs(Number(entry.savings_pct) - 100 * value) < 1e-8);
    for (const [i, key] of ['baseline', 'optimized'].entries()) {
      const arm = row[key];
      assert.equal(arm.attempts, row.repeat ? 5 : 10);
      assert.equal(arm.passes, Number(entry[key + '_eventual_passes']));
      assert.equal(arm.tokens, arm.input + arm.output + arm.cacheRead + arm.cacheWrite);
      assert.equal(arm[price], Number(entry[key + '_estimated_usd']));
      const v = perSuccess(arm, price);
      assert.equal(report.stats[3][i + 1], v === null ? '—' : '$' + v.toFixed(6));
    }
  }
  assert.equal(lines.length, 0);
  assert.match(await page('constraints.html'), /connect-src 'none'/);
});
