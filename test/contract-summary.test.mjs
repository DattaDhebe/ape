import assert from 'node:assert/strict';
import test from 'node:test';
import { analyze, diagnostic, cost, percent } from '../docs/scope/contract-summary.mjs';
import { protocol } from '../eval/agent/reply-contract/panel.mjs';

const study = await protocol();
function sample() {
  return study.blocks.flatMap(({ agent, round, arm, order }) => order.map(({ id, workload, language }) => ({
    agent, arm, round, id, workload, language, matched: true, status: 'complete',
    calls: [{ input: arm === 'conditional' ? 96 : 196, cacheRead: 0, cacheWrite: 0, output: 1, extraCost: 0 }],
    kind: workload === 'code' ? 'plain' : workload === 'writing' ? 'prose' : 'exact',
    working: workload === 'code', passed: true,
  })));
}

test('adoption requires both original controls and also protects the deployed setup', () => {
  const panel = sample();
  assert.equal(analyze(panel).cleared, 8);
  const change = (arm, workload, update) => panel.filter(r =>
    r.agent === 'codex' && r.arm === arm && r.workload === workload).forEach(update);
  change('repeat', 'writing', r => { r.calls[0].input = 96; });
  change('current', 'classification', r => { r.calls[0].input = 46; });
  change('current', 'extraction', r => { if (r.round === 3) r.passed = false; });
  for (const arm of ['original','repeat','conditional']) {
    change(arm, 'code', r => { if (r.round === 2 && r.language === 'en') r.passed = false; });
  }
  const result = analyze(panel);
  assert.equal(result.cleared, 4);
  assert.deepEqual(result.checks.slice(0, 4).map(v => v.reason), [
    'Lost a current pass', 'Inconclusive', 'Current cost check failed', 'Below target',
  ]);
  assert.ok(result.checks.slice(4).every(c => c.reason === 'Stretch'));
});

test('distinguish delivery failures, fenced solutions and missing charges from a zero price', () => {
  const group = sample().filter(r => r.agent === 'claude' && r.arm === 'original' &&
    r.workload === 'code' && r.round === 1);
  Object.assign(group[0], { kind: 'fenced', passed: false });
  Object.assign(group[1], { kind: 'failed', passed: false, working: false, status: 'exit' });
  Object.assign(group[2], { kind: 'failed', passed: false, working: false, calls: [], status: 'unmetered' });
  assert.deepEqual(diagnostic(group), {
    complete: 2, limits: 0, exits: 1, missing: 1, plain: 1, working: 2, fenced: 1,
    wrapped: 0, repairs: 4, correct: 1, generated: null,
  });
  assert.equal(cost({ passed: 0, unit: null }), 'Undefined');
  assert.equal(cost({ passed: 1, unit: null }), 'Unknown');
  assert.equal(percent(null), '—');
});
