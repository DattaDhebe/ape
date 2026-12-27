import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import view from '../docs/languages/view.js';
import { languageFiles } from '../scripts/export-languages.mjs';
import { perPass, saved } from '../eval/agent/languages/metrics.mjs';

const local = async file => (await readFile(new URL('../docs/languages/' + file, import.meta.url), 'utf8')).replaceAll('\r\n', '\n');

test('offline page and download reproduce the graded comparison for every language', async () => {
  const files = await languageFiles();
  for (const [file, content] of files) assert.equal(await local(file), content);
  const script = files.get('results.js');
  assert.match(script, /^globalThis\.APE_LANGUAGES = .*;\n$/);
  const { rows, guides } = JSON.parse(script.slice(script.indexOf('{'), -2));
  assert.deepEqual(Object.keys(guides), ['en', 'es', 'hi', 'ja']);
  assert.doesNotMatch(script, /"(request|reply|answer|path|message|prompt|rubric|expected|trials|votes)"\s*:/);
  const keysByView = new Set(rows.map(r => [r.language, r.agent, r.workload, r.repeat].join(' ')));
  assert.equal(keysByView.size, rows.length);
  assert.ok(!rows.some(r => r.language === 'hi' && r.agent === 'claude'));
  assert.equal(rows.filter(r => r.language === 'es').length, 30);
  assert.equal(rows.filter(r => r.language === 'hi').length, 10);
  assert.equal(rows.filter(r => r.language === 'ja').length, 20);
  const csv = files.get('comparison.csv').trimEnd().split('\n');
  assert.equal(csv.length, 271);
  const keys = csv.shift().split(',');
  let pos = 0;
  for (const row of rows) {
    assert.equal(row.singleRound, row.language !== 'es');
    if (row.singleRound) {
      assert.ok(row.contrasts.every(c => !c.threshold && !c.target && !c.stretchTarget));
      assert.match(view.describe(row, 1, 'discounted').status, /One matched round/);
      assert.notEqual(row.repeat, 2);
      if (!row.repeat) continue;
    }
    for (const [i, pair] of row.contrasts.entries()) for (const price of ['discounted', 'full']) {
      const cells = csv[pos++].split(',');
      assert.equal(cells.length, keys.length);
      const line = Object.fromEntries(keys.map((key, k) => [key, cells[k]]));
      const before = row[pair.from], after = row[pair.to];
      const display = view.describe(row, i, price);
      assert.deepEqual([line.agent, line.language, line.workload, line.repeat, line.price, line.from, line.to],
        [row.agent, row.language, row.workload, String(row.repeat || 'both'), price, pair.from, pair.to]);
      assert.equal(after.passes - before.passes, pair.gained - pair.lost);
      assert.equal(Number(line.tokens_after), after.input + after.output + after.cacheRead + after.cacheWrite);
      assert.equal(Number(line.target), Number(pair.target));
      assert.equal(display.headline, view.change(perPass(before, price), perPass(after, price)));
      const percent = saved(before, after, price);
      if (percent === null) assert.equal(line.per_success_savings_pct, '');
      else assert.ok(Math.abs(100 * percent - Number(line.per_success_savings_pct)) < 1e-8);
      for (const [n, arm] of [before, after].entries()) {
        const cost = perPass(arm, price);
        assert.equal(display.stats[0][n + 1], arm.passes + '/' + arm.attempts);
        assert.equal(display.stats[3][n + 1], cost === null ? '—' : '$' + cost.toFixed(5));
        assert.equal(arm.attempts, (row.workload === 'all' ? 8 : 2) * (row.repeat ? 1 : 2));
      }
    }
  }
  assert.equal(pos, csv.length);
});

test('the page distinguishes cost increases, no successes, client interruptions and tiny changes', () => {
  assert.equal(view.change(1, 0.7), '30.0% lower cost per success');
  assert.equal(view.change(1, 1.52), '52.0% higher cost per success');
  assert.equal(view.change(1, 1), 'Same cost per success');
  assert.equal(view.change(1, 1.0003), '<0.1% higher cost per success');
  assert.equal(view.change(null, 0), 'No cost comparison');
  const project = { attempts: 4, passes: 0, tokens: 55, discounted: 0.01,
    calls: 4, input: 40, output: 15, cacheRead: 0, cacheWrite: 0, consulted: 0, working: 1,
    tests: 1, seen: 0, exits: 0, limits: 0, missing: 0 };
  const translated = { ...project, passes: 1, missing: 1, discounted: null, knownDiscounted: 0.003 };
  const row = { project, translated, interrupted: true,
    contrasts: [{ from: 'project', to: 'translated', lost: 0, gained: 1, lostWorking: 1 }] };
  const report = view.describe(row, 0, 'discounted');
  assert.deepEqual(report.stats[3], ['Per success', '—', '—']);
  assert.equal(report.stats[2][2], '≥$0.00300');
  assert.match(report.status, /minimums/);
  assert.match(report.flips, /1 working fix lost/);
  assert.match(view.describe({ ...row, translated: project }, 0, 'discounted').status, /elsewhere/);
});
