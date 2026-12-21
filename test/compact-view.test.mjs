import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { published } from '../eval/agent/compact/evidence.mjs';

const read = file => readFileSync(new URL('../docs/agents/' + file, import.meta.url), 'utf8');
const { breakdown, hasCompact, compactDecision, auditRows } = runInNewContext(read('workspace.js') + '\nworkspaceView', {
  number: String, dollars: String,
});
const columns = rows => Object.fromEntries(rows.map(([key, pair]) => [key, [...pair]]));

test('Compact distinguishes changes, misroutes, source credit and missing charges in non-code requests', () => {
  const baseline = {
    attempts: 4, first: 0, shown: 0, wrong: 0, required: 2, missedSource: 1, consulted: 1,
    inline: 2, inlinePassed: 0, fileTasks: 2, filePassed: 0, unknownCalls: 0,
    toolCounts: {}, statuses: {}, variableCost: 0.004,
  };
  const optimized = {
    ...baseline, first: 2, inlinePassed: 1, filePassed: 1, shown: 3, wrong: 1, unknownCalls: 1,
  };
  const groups = { extraction: { byRepeat: [{ repeat: 2, baseline, optimized }] } };
  const view = breakdown(groups, 'extraction', '2', 'compact');
  assert.deepEqual(columns(view.guided), {
    'Role selected': [0, 3], 'Wrong role': [0, 1], 'No metered change': [4, 1],
  });
  assert.deepEqual(columns(view.sources), {
    'Document required': [2, 2], 'Document verified': [1, 1], 'Passed with document': [0, 1],
    'Document unconfirmed': [1, 1], 'Original code read': [0, 0],
  });
  assert.deepEqual(columns(view.subsets), { 'Self-contained': ['0/2', '1/2'], 'Needs a file': ['0/2', '1/2'] });
  assert.deepEqual(columns(view.usage)['Cost per pass'], [null, null]);
  assert.deepEqual(columns(view.usage)['Known spend'], [0.004, 0.004]);
  const report = { selection: { eligible: false }, qualifies: { claude: false } };
  const decision = compactDecision(report, 'claude', { extraction: { baseline, optimized } }, 0);
  assert.match(decision, /blocks rollout for both clients/);
  assert.match(decision, /wrong role in 1 project session\./);
  assert.match(decision, /inconclusive/);
});

test('Compact counts rejected edits, working fixes and completed requests separately', () => {
  const part = { attempts: 4, first: 1 };
  const baseline = {
    attempts: 8, first: 2, shown: 0, wrong: 0, edited: 4, publicPassed: 3, publicFailed: 1,
    toolCounts: {}, statuses: {}, unknownCalls: 0, variableCost: 0.008,
    edits: {
      full: 4, fullRejected: 1, partial: 2, rejected: 1, targeted: 1, targetedPass: 0,
      executable: 3, verified: 1, missedCheck: 1, named: part, unnamed: part, asked: part, implicit: part,
    },
  };
  const optimized = {
    ...baseline, first: 3, shown: 7, gained: 2, lost: 1,
    edits: { ...baseline.edits, verified: 2, missedCheck: 0, asked: { ...part, first: 2 }, named: { ...part, first: 2 } },
  };
  const view = breakdown({ code: { baseline, optimized } }, 'all', 'all', 'compact');
  assert.deepEqual(columns(view.writes), {
    'Full saves': [3, 3], 'Full writes rejected': [1, 1], 'Targeted attempts': [2, 2], 'Targeted saves': [1, 1],
    'Targeted edits rejected': [1, 1], 'All write attempts': [6, 6],
  });
  assert.deepEqual(columns(view.repairs)['Passed all ten tests'], [3, 3]);
  assert.deepEqual(columns(view.repairs)['Missed required check'], [1, 0]);
  assert.deepEqual(columns(view.repairs)['Completed requests'], [2, 3]);
  assert.deepEqual(columns(view.slices)['Tests requested'], ['1/4', '2/4']);
  assert.deepEqual(Array.from(view.changes), [2, 1]);
});

test('Compact dashboard matches published evidence for both clients, prices, workloads and repeats', async () => {
  const html = read('index.html');
  assert.match(html, /value="compact"/);
  for (const id of ['panel', 'edits', 'repairs', 'writes', 'slices', 'changes', 'outcome']) {
    assert.ok(html.includes('id="compact-' + id + '"'));
  }
  const report = await published();
  const stored = JSON.parse(runInNewContext(read('results.js') + '\nJSON.stringify(compactReport)'));
  assert.deepEqual(stored, report);
  assert.equal(hasCompact(stored), true);
  assert.equal(auditRows(report.selection).reduce((n, [, [requests]]) => n + requests, 0), 96);
  const partial = structuredClone(stored);
  delete partial.selection.tally.controls;
  assert.equal(hasCompact(partial), false);
  delete stored.results.cold.claude.code.byRepeat[1].optimized.edits.asked;
  assert.equal(hasCompact(stored), false);
  for (const band of Object.values(report.results)) for (const tasks of Object.values(band)) {
    for (const scope of ['all', ...Object.keys(tasks)]) for (const round of ['all', '1', '2']) {
      const view = breakdown(tasks, scope, round, 'compact');
      const selected = group => round === 'all' ? group : group.byRepeat[Number(round) - 1];
      const groups = (scope === 'all' ? Object.values(tasks) : [tasks[scope]]).map(selected);
      if (scope !== 'all') assert.equal(view.savings, selected(tasks[scope]).savings);
      const usage = columns(view.usage);
      for (const [i, arm] of ['baseline', 'optimized'].entries()) {
        const sum = k => groups.reduce((n, g) => n + g[arm][k], 0);
        const values = rows => Array.from(rows, row => row[1][i]);
        for (const rows of [view.usage, view.actions, view.guided, view.sources, view.repairs, view.writes]) {
          assert.ok(values(rows).every(n => n === null || Number.isFinite(n)));
        }
        assert.equal(usage.Sessions[i], sum('attempts'));
        assert.equal(usage['First passes'][i], sum('first'));
        assert.equal(usage['Metered calls'][i], sum('calls'));
        assert.equal(usage['Cost per pass'][i], sum('unknownCalls') || !sum('first') ? null : sum('variableCost') / sum('first'));
        assert.deepEqual(values(view.guided), [sum('shown'), sum('wrong'), sum('attempts') - sum('shown')]);
        const code = ['code', 'all'].includes(scope) ? selected(tasks.code)[arm] : null;
        assert.deepEqual(values(view.sources), [sum('required'), sum('required') - sum('missedSource'),
          sum('filePassed') - (code?.first ?? 0), sum('missedSource'), code?.consulted ?? 0]);
        const fraction = (n, total) => total ? n + '/' + total : '—';
        assert.deepEqual(values(view.subsets), [fraction(sum('inlinePassed'), sum('inline')), fraction(sum('filePassed'), sum('fileTasks'))]);
        for (const rows of [view.pairs, view.checks, view.repairCosts]) assert.equal(rows.length, 0);
        if (!code) {
          for (const rows of [view.repairs, view.writes, view.slices, view.changes]) assert.equal(rows.length, 0);
          continue;
        }
        const e = code.edits;
        assert.deepEqual(values(view.repairs), [code.attempts, code.shown, code.edited, e.targeted, e.targetedPass,
          code.publicFailed, code.publicPassed, e.executable, e.verified, e.missedCheck, code.first]);
        assert.deepEqual(values(view.writes), [e.full - e.fullRejected, e.fullRejected, e.partial, e.partial - e.rejected,
          e.rejected, e.full + e.partial]);
        assert.deepEqual(values(view.slices), [e.named, e.unnamed, e.asked, e.implicit].map(r => fraction(r.first, r.attempts)));
        if (i) assert.deepEqual(Array.from(view.changes), [code.gained, code.lost]);
      }
    }
  }
});
