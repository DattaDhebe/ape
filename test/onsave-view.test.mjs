import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { published } from '../eval/agent/onsave/evidence.mjs';

const read = file => readFileSync(new URL('../docs/agents/' + file, import.meta.url), 'utf8');
const { breakdown, hasOnSave } = runInNewContext(read('workspace.js') + '\nworkspaceView', {
  number: String, dollars: String,
});
const columns = rows => Object.fromEntries(rows.map(([key, pair]) => [key, [...pair]]));

test('On save separates sessions, manual calls and automatic runs and suppresses unknown unit costs', () => {
  const baseline = {
    attempts: 8, first: 0, edited: 3, publicPassed: 2, checked: 1, shown: 0, unknownCalls: 0,
    toolCounts: { check: 3 }, statuses: {}, variableCost: 0.004,
    checks: { runs: 0, passed: 0, failed: 0, unavailable: 0, received: 0,
      executable: 1, missed: 1, verified: 1, manual: 0, asked: 0, implicit: 0, named: 0, unnamed: 0 },
  };
  const optimized = {
    ...baseline, first: 2, checked: 0, shown: 3, unknownCalls: 1, toolCounts: { check: 0 },
    checks: { runs: 6, passed: 2, failed: 3, unavailable: 1, received: 4,
      executable: 2, missed: 0, verified: 2, manual: 1, asked: 1, implicit: 1, named: 0, unnamed: 2 },
  };
  const view = breakdown({ code: { baseline, optimized } }, 'code', 'all', 'onsave');
  const usage = columns(view.usage);
  assert.deepEqual(usage['Agent called check'], [1, 0]);
  assert.deepEqual(usage['Saw automatic result'], [0, 3]);
  assert.deepEqual(usage['Cost per pass'], [null, null]);
  assert.deepEqual(columns(view.checks), {
    'Agent check calls': [3, 0], 'Automatic passes': [0, 2], 'Automatic failures': [0, 3],
    'Result unavailable': [0, 1], 'Results received': [0, 4], 'Automatic runs': [0, 6],
  });
  assert.deepEqual(columns(view.repairs)['Missed requested check'], [1, 0]);
  assert.deepEqual(columns(view.repairs)['Manual checks only'], [0, 1]);
  assert.deepEqual(columns(view.repairs)['Completed requests'], [0, 2]);
  assert.deepEqual(columns(view.slices)['File unspecified'], ['0/4', '2/4']);
});

test('On save dashboard matches the published evidence across clients, prices, workloads and repeats', async () => {
  const html = read('index.html');
  assert.match(html, /value="onsave"/);
  for (const id of ['panel', 'detail', 'repairs', 'checks', 'slices', 'changes', 'outcome']) {
    assert.ok(html.includes('id="onsave-' + id + '"'));
  }
  const report = await published();
  const stored = JSON.parse(runInNewContext(read('results.js') + '\nJSON.stringify(onsaveReport)'));
  assert.deepEqual(stored, report);
  assert.equal(hasOnSave(stored), true);
  delete stored.results.cold.claude.code.byRepeat[1].optimized.checks.manual;
  assert.equal(hasOnSave(stored), false);
  for (const band of Object.values(report.results)) for (const tasks of Object.values(band)) {
    for (const scope of ['all', ...Object.keys(tasks)]) for (const round of ['all', '1', '2']) {
      const view = breakdown(tasks, scope, round, 'onsave');
      const selected = group => round === 'all' ? group : group.byRepeat[Number(round) - 1];
      const groups = (scope === 'all' ? Object.values(tasks) : [tasks[scope]]).map(selected);
      const usage = columns(view.usage);
      if (scope !== 'all') assert.equal(view.savings, selected(tasks[scope]).savings);
      for (const [i, arm] of ['baseline', 'optimized'].entries()) {
        const sum = k => groups.reduce((n, g) => n + g[arm][k], 0);
        const expected = !sum('first') || sum('unknownCalls') ? null : sum('variableCost') / sum('first');
        assert.equal(usage['Cost per pass'][i], expected);
        assert.equal(usage.Sessions[i], sum('attempts'));
        assert.equal(usage['Saw automatic result'][i], sum('shown'));
        assert.equal(usage['Agent called check'][i], sum('checked'));
        assert.equal(usage['Metered calls'][i], sum('calls'));
        for (const rows of [view.usage, view.actions]) {
          assert.ok(rows.every(row => row[1][i] === null || Number.isFinite(row[1][i])));
        }
        if (scope !== 'all' && scope !== 'code') {
          assert.equal(sum('shown'), 0);
          assert.equal(groups[0].meetsTarget, false);
          for (const rows of [view.repairs, view.checks, view.slices, view.changes]) assert.equal(rows.length, 0);
          continue;
        }
        const values = rows => Array.from(rows, row => row[1][i]);
        const code = selected(tasks.code)[arm];
        const c = code.checks;
        assert.deepEqual(values(view.repairs), [code.attempts, code.edited, code.publicPassed, c.executable,
          c.verified, c.missed, c.manual, code.first]);
        assert.deepEqual(values(view.checks), [code.toolCounts.check, c.passed, c.failed, c.unavailable, c.received, c.runs]);
        assert.equal(c.passed + c.failed + c.unavailable, c.runs);
        assert.equal(c.implicit + c.asked, code.first);
        assert.equal(c.named + c.unnamed, code.first);
        const total = round === 'all' ? 8 : 4;
        assert.deepEqual(values(view.slices), [c.named, c.unnamed, c.asked, c.implicit].map(n => n + '/' + total));
        if (i) assert.deepEqual(Array.from(view.changes), [code.gained, code.lost]);
      }
    }
  }
});
