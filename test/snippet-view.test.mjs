import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { published } from '../eval/agent/snippet/evidence.mjs';

const read = file => readFileSync(new URL('../docs/agents/' + file, import.meta.url), 'utf8');
const { breakdown, hasSnippet } = runInNewContext(read('workspace.js') + '\nworkspaceView', {
  number: String, dollars: String,
});

test('Snippet counts rejected writes separately and withholds costs for missing usage or zero passes', () => {
  const tasks = runInNewContext(read('results.js') + '\nprecheckReport.results.observed.codex');
  const { baseline, optimized } = tasks.code;
  const slice = { attempts: 6, first: 0 };
  const edits = {
    full: 4, fullRejected: 1, partial: 7, rejected: 2, targeted: 3, targetedPass: 0,
    executable: 1, verified: 0, missedCheck: 1,
    asked: slice, implicit: slice, named: slice, unnamed: slice,
  };
  Object.assign(baseline, { first: 0, edits });
  Object.assign(optimized, { first: 1, unknownCalls: 1, edits: { ...edits, fullRejected: 2, rejected: 4 } });
  const view = breakdown(tasks, 'code', 'all', 'snippet');
  assert.deepEqual(Array.from(view.usage.at(-1)[1]), [null, null]);
  assert.deepEqual(Object.fromEntries(view.writes.map(([key, pair]) => [key, [...pair]])), {
    'Full saves': [3, 2], 'Full writes rejected': [1, 2],
    'Targeted saves': [5, 3], 'Targeted edits rejected': [2, 4], 'All write attempts': [11, 11],
  });
  assert.deepEqual(Array.from(view.repairs.find(([key]) => key === 'Missed required check')[1]), [1, 1]);
});

test('Snippet dashboard reconciles both clients and prices with the frozen study by workload and repeat', async () => {
  const html = read('index.html');
  assert.match(html, /value="snippet"/);
  for (const id of ['panel', 'edits', 'repairs', 'writes', 'slices', 'spend', 'outcome', 'changes']) {
    assert.ok(html.includes('id="snippet-' + id + '"'));
  }
  const report = await published();
  const stored = JSON.parse(runInNewContext(read('results.js') + '\nJSON.stringify(snippetReport)'));
  assert.deepEqual(stored, report);
  assert.equal(hasSnippet(stored), true);
  delete stored.results.cold.claude.code.byRepeat[1].optimized.edits;
  assert.equal(hasSnippet(stored), false);
  for (const band of Object.values(report.results)) for (const tasks of Object.values(band)) {
    for (const scope of ['all', ...Object.keys(tasks)]) for (const round of ['all', '1', '2']) {
      const view = breakdown(tasks, scope, round, 'snippet');
      const selected = group => round === 'all' ? group : group.byRepeat[Number(round) - 1];
      const groups = (scope === 'all' ? Object.values(tasks) : [tasks[scope]]).map(selected);
      for (const [i, arm] of ['baseline', 'optimized'].entries()) {
        const sum = key => groups.reduce((n, group) => n + group[arm][key], 0);
        const values = rows => Array.from(rows, row => row[1][i]);
        const cost = !sum('first') || sum('unknownCalls') ? null : sum('variableCost') / sum('first');
        assert.equal(view.usage.at(-1)[1][i], cost);
        assert.equal(view.usage[0][1][i], sum('attempts'));
        if (scope !== 'all' && scope !== 'code') {
          assert.equal(sum('shown'), 0);
          assert.equal(groups[0].meetsTarget, false);
          for (const rows of [view.repairs, view.repairCosts, view.writes, view.slices, view.changes]) {
            assert.equal(rows.length, 0);
          }
          continue;
        }
        const code = selected(tasks.code)[arm];
        const e = code.edits;
        assert.deepEqual(values(view.repairs), [code.attempts, code.shown, code.edited, e.targeted, e.targetedPass,
          e.executable, e.verified, e.missedCheck, code.first]);
        assert.deepEqual(values(view.writes), [e.full - e.fullRejected, e.fullRejected, e.partial - e.rejected,
          e.rejected, code.toolCounts.write_file]);
        assert.deepEqual(values(view.slices), [e.named, e.unnamed, e.asked, e.implicit].map(s => s.first + '/' + s.attempts));
        assert.equal(view.repairCosts.reduce((n, row) => n + row[1][i], 0), code.calls);
        assert.ok(Math.abs(view.repairCosts.reduce((n, row) => n + row[2][i], 0) - code.variableCost) < 1e-12);
        if (i) assert.deepEqual(Array.from(view.changes), [code.gained, code.lost]);
      }
    }
  }
});
