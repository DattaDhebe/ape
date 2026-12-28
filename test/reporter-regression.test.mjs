import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { replay } from '../eval/reporter/regression/run.mjs';
import { measure, summary } from '../eval/reporter/regression/measure.mjs';
import { check, recorded } from '../eval/reporter/regression/verify.mjs';

test('installed regression and full public checks agree on all 18 frozen revisions', async () => {
  const rows = measure(await replay());
  const { stats, eligible } = check(rows);
  assert.ok(eligible);
  assert.deepEqual([stats.focused.falsePass, stats.both.falsePass, stats.installed.falsePass], [6, 1, 1]);
  assert.equal(stats.installed.falseReject, 0);
  assert.equal(rows.filter(r => r.ranExtra).length, 12);
  assert.deepEqual(rows.filter(r => r.installed && !r.independent).map(r => [r.language, r.revision]), [['es', '2']]);
  assert.throws(() => check(rows.slice(1)));
  assert.throws(() => check(rows.map(r => ({ ...r, installed: r.independent }))));
});

test('published counts distinguish extra coverage from shorter test output and include every edit', () => {
  const groups = [
    [recorded, 3007, 5636, 4166],
    [recorded.filter(r => r.revision.length === 1), 1682, 3861, 3000],
    [recorded.filter(r => r.independent), 460, 712, 132],
  ];
  for (const [rows, ...expected] of groups) {
    const stats = summary(rows);
    assert.deepEqual(Object.values(stats).map(s => s.tokens), expected);
  }
  assert.equal(summary(recorded.filter(r => !r.independent)).installed.falsePass, 1);
  const html = readFileSync(new URL('../docs/reporter/index.html', import.meta.url), 'utf8');
  for (const field of ['repair-findings', 'repair-versions', 'repair-project', 'repair-bars', 'repair-comparison']) {
    assert.equal(html.split('id="' + field + '"').length, 2);
  }
  assert.ok(html.includes('reporter --regression checks/extra.mjs'));
  assert.match(html, /regression-data\.js" defer[\s\S]*regression\.js" defer/);
  assert.ok(html.includes('href="regression.csv" download'));
});
