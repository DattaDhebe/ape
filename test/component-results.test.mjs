import assert from 'node:assert/strict';
import test from 'node:test';
import { readText } from '../eval/run.mjs';
import * as first from '../eval/agent/reference-focus/screen.mjs';
import * as next from '../eval/agent/component/screen.mjs';

const read = path => readText(new URL('../' + path, import.meta.url));

test('two independent handbook checks reproduce the decisions, fallback byte totals and display', async () => {
  const html = await read('docs/opening-read/index.html');
  const summary = await read('eval/agent/component/README.md');
  for (const [runner, bytes, total, coverage, expected, bad] of [
    [first, 13137, 115730, [2, 1, 0, 1], [[1, 0], [2, 1], [1, 1]], [19, 34]],
    [next, 18395, 107181, [3, 0, 2, 3], [[3, 1], [3, 1], [2, 1]], [9, 16, 33]],
  ]) {
    const input = await runner.fixtures();
    if (runner === next) assert.equal(input.planSha256, '98f2369e21ce7c58385096e9cc7a2b335d8bed59f030a7b7b22c72cf0e84d323');
    const report = runner.screen(input);
    assert.equal(report.eligible, false);
    assert.equal(report.wrong, 0);
    assert.equal(report.bytes, bytes);
    assert.deepEqual(Object.values(report.coverage), coverage);
    const hits = report.items.filter(t => t.actual === t.target);
    const errors = report.checks.filter(t => t.actual !== null);
    assert.deepEqual(errors.map(t => t.id), bad.map(i => 'control-' + i));
    assert.deepEqual(['en', 'es', 'fr'].map(l => [hits, errors].map(list =>
      list.filter(t => t.language === l).length)), expected);
    assert.equal(report.items.reduce((sum, t) => sum + t.bytes, 0), total);
    assert.ok(summary.includes(total.toLocaleString('en-US')));
    assert.ok(html.includes('value="' + hits.length + '" max="12"'));
    assert.ok(html.includes(errors.length + ' of 36 controls'));
    await first.verifyRepairs(input.tasks);
  }
});
