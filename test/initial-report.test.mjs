import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { protocol, source } from '../eval/agent/initial/run.mjs';
import { verify } from '../eval/agent/initial/report.mjs';
import { initialScript, outcome } from '../scripts/export-initial.mjs';

const study = await protocol();
const ledger = JSON.parse(await source('evidence.json'));
const { results } = verify(study, ledger);
const view = file => source('../../../docs/reporter/' + file);
const script = await view('initial-data.js');
const report = JSON.parse(script.match(/^const initialReport = (.+);$/m)[1]);
const compare = runInNewContext(await view('initial.js') + '\ninitialComparison');
const close = (actual, expected) => expected === null ? assert.equal(actual, null) :
  assert.ok(Math.abs(actual - expected) < 1e-10, actual + ' differs from ' + expected);

test('first-read page ships only coded outcomes and aggregates from all 144 sessions', async () => {
  assert.equal(script, await initialScript());
  assert.match(await view('initial.html'), /src="initial-data\.js"[\s\S]*src="initial\.js"/);
  assert.match(await view('index.html'), /href="initial\.html"/);
  assert.equal(study.planSha256, 'cd593e593a380140ebf252455134ecdba8b57f205e45f2ccfeaa4b93e1d5f1b1');
  assert.equal(ledger.blocks.flatMap(b => b.trials).length, 144);
  for (const [i, b] of ledger.blocks.entries()) {
    assert.equal(b.planSha256, study.planSha256);
    assert.deepEqual(b.trials.map(t => t.id), study.blocks[i].schedule.map(t => t.id));
  }
  for (const votes of ledger.reviews) {
    assert.equal(votes.length, 3);
    for (const vote of votes) assert.match(vote, /^[01]{4}$/);
  }
  assert.doesNotMatch(JSON.stringify(ledger), /"(?:answer|request|rubric|prompt|path|content|text|messages|tool_call_id)":/);
  for (const groups of Object.values(report)) {
    for (const g of Object.values(groups)) {
      assert.ok(['met', 'missed', 'inconclusive', 'control'].includes(g.verdict));
      assert.equal(g.repeats.length, 2);
      for (const side of g.repeats.flat()) {
        const { results, ...counts } = side;
        assert.ok(Object.values(counts).every(n => Number.isSafeInteger(n) && n >= 0));
        assert.equal(results.length, counts.attempts);
        assert.equal(results.filter(v => v === 'passRead').length, counts.onlyEarly);
        assert.equal(results.filter(v => v === 'pass').length, counts.first - counts.onlyEarly);
      }
    }
  }
});

test('the page reproduces both price schedules, every repeat and paired changes from the frozen scorer', () => {
  for (const [band, agents] of Object.entries(results)) {
    for (const [agent, groups] of Object.entries(agents)) {
      for (const [name, group] of Object.entries(groups)) {
        for (const row of [group, ...group.byRepeat]) {
          const summary = compare(report[agent], name, row === group ? 0 : row.repeat, band === 'observed', 0);
          close(summary.savings, row.savings);
          assert.equal(summary.gained, row.gained);
          assert.equal(summary.lost, row.lost);
          assert.equal(summary.cases.length, row.baseline.attempts);
          for (const [index, actual] of summary.sides.entries()) {
            const expected = index ? row.optimized : row.baseline;
            close(actual.perPass, expected.costPerSuccess);
            close(actual.tokensPerPass, expected.costPerSuccess === null ? null :
              (expected.input + expected.cacheRead + expected.cacheWrite + expected.output) / expected.first);
            close(actual.cost, expected.variableCost);
            for (const k of ['calls', 'attempts', 'first', 'attached', 'manual', 'unknownCalls', 'onlyEarly']) {
              assert.equal(actual[k], expected[k]);
            }
            assert.equal(actual.first, expected.success);
            if (name !== 'code') assert.equal(actual.attached, 0);
          }
        }
      }
    }
  }
});

test('fees count actual test executions even on failures, never rejected requests or individual cases', () => {
  for (const agent of Object.keys(report)) {
    for (const name of study.plan.workloads) {
      const summary = compare(report[agent], name, 0, true, 0.005);
      for (const [index, side] of summary.sides.entries()) {
        const items = study.items.filter(t => t.workload === name);
        const trials = ledger.blocks.filter(b => b.agent === agent && b.arm === (index ? 'optimized' : 'baseline'))
          .flatMap(b => b.trials).filter(t => items.some(item => t.id === item.id));
        const runs = trials.flatMap(t => t.tools || []).filter(a => a.tool === 'check' && Number.isInteger(a.passes));
        const tokens = trials.flatMap(t => t.calls).reduce((sum, c) =>
          sum + c.input + c.cacheRead / 10 + c.cacheWrite * 1.25 + 4 * c.output, 0);
        const cost = tokens / 1e6 + runs.length * 0.005;
        close(side.checks, runs.length * 0.005);
        close(side.cost, cost);
        close(side.perPass, !side.first || side.unknownCalls ? null : cost / side.first);
      }
    }
  }
});

test('missing charges suppress the affected price and flag the interrupted cache history across workloads', () => {
  const groups = structuredClone(report.codex);
  for (const g of Object.values(groups)) for (const side of g.repeats.flat()) side.unknownCalls = 0;
  const [from, to] = groups.code.repeats[1];
  from.first = 1;
  to.first = 0;
  assert.equal(compare(groups, 'code', 2, true, 0).savings, null);
  to.first = 1;
  to.unknownCalls = 1;
  const result = compare(groups, 'code', 0, true, 1);
  assert.equal(result.sides[1].perPass, null);
  assert.equal(result.savings, null);
  assert.ok(result.sides[1].cost > 0);
  assert.equal(compare(groups, 'writing', 1, true, 0).interrupted.length, 0);
  assert.equal(compare(groups, 'writing', 0, true, 0).interrupted.join(), '2');
});

test('the outcome separates missing evidence from bad edits and counts a late read as a missed start', () => {
  const start = { tool: 'check', ok: false, received: true, receivedAt: 2 };
  const edit = { tool: 'write_file', ok: true, at: 2 };
  const final = { tool: 'check', ok: true, received: true, receivedAt: 4 };
  const read = { ...start, via: 'read' };
  const repair = (tools, pass = false, executable = true) =>
    outcome({ tools, executable, pass, status: 'complete' }, study.items[0]);
  assert.equal(repair([read, edit, final], true), 'passRead');
  assert.equal(repair([read, start, edit, final], true), 'pass');
  assert.equal(repair([{ ...read, receivedAt: 3 }, edit, final]), 'before');
  assert.equal(repair([read, edit]), 'after');
  assert.equal(repair([edit]), 'both');
  assert.equal(repair([edit], false, false), 'broken');
  assert.equal(repair([], false, false), 'unsaved');
  assert.equal(outcome({ status: 'complete', tools: [] }, { inline: false }), 'noReport');
  assert.equal(outcome({ status: 'unmetered' }, {}), 'unmetered');
});

test('public repair claims separate completed fixes from working code at the call limit', () => {
  const codex = compare(report.codex, 'code', 0, true, 0);
  const claude = compare(report.claude, 'code', 0, true, 0);
  for (const result of [codex, claude]) {
    assert.equal(result.savings, null);
    assert.equal(result.verdict, 'inconclusive');
    assert.equal(result.sides[0].first, 0);
    assert.equal(result.sides[1].requestedEarly, 6);
    assert.equal(result.sides[1].attached, 12);
  }
  const projects = (result, side, outcome) => Array.from(result.cases)
    .filter(row => row[side] === outcome).map(row => row.index + 1);
  assert.equal(codex.sides[1].executable, 3);
  assert.equal(codex.sides[1].first, 0);
  assert.deepEqual(projects(codex, 'to', 'after'), [4, 3, 4]);
  assert.deepEqual(projects(codex, 'to', 'hidden'), [1, 2, 5, 1, 5]);
  assert.equal(claude.sides[1].executable, 4);
  assert.equal(claude.sides[1].first, 2);
  assert.deepEqual(projects(claude, 'to', 'limitWorking'), [1, 1]);
  assert.deepEqual(projects(claude, 'to', 'passRead'), [3, 3]);
  assert.deepEqual(projects(claude, 'from', 'unmetered'), [6, 6]);
});
