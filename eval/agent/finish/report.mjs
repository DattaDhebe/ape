import assert from 'node:assert/strict';
import { auditTrial as auditRepair } from '../boundary/report.mjs';

const agents = ['codex', 'claude'];
const arms = ['baseline', 'receipts', 'optimized'];
const pairs = [['baseline', 'optimized'], ['baseline', 'receipts'], ['receipts', 'optimized']];
const fields = (object, names) => assert.deepEqual(Object.keys(object).sort(), names.split(' ').sort());

export function auditTrial(plan, block, item, row) {
  assert.ok(arms.includes(block.arm));
  const { finish, ...trial } = row;
  assert.equal(typeof finish, 'boolean');
  const arm = block.arm === 'baseline' ? 'baseline' : 'optimized';
  const facts = auditRepair(plan, { ...block, arm }, item, trial);
  if (finish) {
    // A local reply can finish an attempt even if independent tests later
    // reject the repair. Only the charged calls belong in the usage totals.
    assert.equal(block.arm, 'optimized');
    assert.ok(item.workload === 'code' && item.file && item.countsOnly === true);
    assert.equal(row.status, 'complete');
    const last = row.charges.length;
    assert.ok(last < plan.limit);
    assert.deepEqual(row.tools.at(-1), ['check', last, true, facts.total, null]);
    assert.ok(row.tools.at(-2)?.[1] < last, 'Expected one tool on the final metered turn.');
    assert.equal(facts.checks.at(-1)?.stage, 'after');
    assert.equal(row.user?.[0]?.[1], facts.total - 1);
    assert.deepEqual(row.user[1], ['manual', facts.total]);
  }
  return facts;
}

function summarize(trials, rates) {
  const calls = trials.flatMap(t => t.charges);
  const unknown = trials.filter(t => t.status === 'unmetered').length;
  const tokens = Object.fromEntries(['input', 'cacheRead', 'cacheWrite', 'output'].map((k, i) =>
    [k, calls.reduce((sum, call) => sum + call[i], 0)]));
  const bill = prices => unknown ? null : Number((Object.entries(tokens)
    .reduce((sum, [k, n]) => sum + n * prices[k], 0) / 1e6).toFixed(10));
  return {
    attempts: trials.length, passes: trials.filter(t => t.pass).length,
    observed: trials.filter(t => t.observed).length, working: trials.filter(t => t.working).length,
    calls: calls.length, unknown, automatic: trials.reduce((sum, t) => sum + t.host.length, 0),
    manual: trials.reduce((sum, t) => sum + t.manual, 0), finishes: trials.filter(t => t.finish).length,
    cost: bill(rates), full: bill({ ...rates, cacheRead: rates.input, cacheWrite: rates.input }), ...tokens,
  };
}

export function savings({ baseline, optimized }, key, fee = 0) {
  const valid = n => Number.isFinite(n) && n >= 0;
  if (!['cost', 'full'].includes(key) || !valid(fee)) return null;
  function price(arm) {
    if (!arm.passes || arm.unknown || !valid(arm[key])) return null;
    return (arm[key] + fee * (arm.automatic + arm.manual)) / arm.passes;
  }
  const before = price(baseline), after = price(optimized);
  if (!before || !valid(before) || !valid(after)) return null;
  const saved = 1 - after / before;
  return Number.isFinite(saved) ? saved : null;
}

function gradedTrials(study, data) {
  fields(data, 'plan blocks grades');
  assert.equal(data.plan, study.planSha256);
  assert.equal(data.blocks.length, study.blocks.length);
  const items = new Map(study.items.map(item => [item.id, item]));
  assert.equal(items.size, study.items.length);
  const grades = new Map(), seen = new Set();
  for (const [i, grade] of data.grades.entries()) {
    fields(grade, 'id task votes');
    assert.equal(grade.id, 'R' + (i + 1));
    const workload = items.get(grade.task)?.workload;
    assert.ok(['code', 'writing'].includes(workload));
    assert.ok(Array.isArray(grade.votes) && grade.votes.length === 3);
    for (const vote of grade.votes) assert.match(vote, workload === 'code' ? /^[01]$/ : /^[01]{4}$/);
    const pass = [...grade.votes[0]].every((_, n) => grade.votes.filter(v => v[n] === '1').length >= 2);
    grades.set(grade.id, { task: grade.task, pass });
  }
  const trials = [], blocks = new Set();
  for (const [i, { agent, arm, repeat, schedule }] of study.blocks.entries()) {
    const { rows, ...meta } = data.blocks[i];
    assert.deepEqual(meta, { agent, arm, repeat });
    assert.ok(agents.includes(agent) && arms.includes(arm) && [1, 2].includes(repeat));
    blocks.add([agent, arm, repeat].join('/'));
    assert.equal(rows.length, items.size);
    assert.deepEqual(schedule.map(t => t.id).sort(), [...items.keys()].sort());
    for (const [j, row] of rows.entries()) {
      const item = items.get(schedule[j].id);
      const facts = auditTrial(study.plan, meta, item, row);
      assert.equal(Object.hasOwn(row, 'review'), facts.review);
      if (facts.review) {
        assert.equal(grades.get(row.review)?.task, item.id);
        seen.add(row.review);
      }
      const pass = facts.valid && (!facts.review || grades.get(row.review).pass);
      trials.push({ ...meta, ...row, workload: item.workload, pass, observed: pass && facts.observed,
        manual: facts.checks.length });
    }
  }
  assert.equal(blocks.size, agents.length * arms.length * 2);
  assert.equal(blocks.size, study.blocks.length);
  assert.equal(seen.size, grades.size);
  return trials;
}

export function verify(study, data) {
  const trials = gradedTrials(study, data);
  const results = [];
  for (const [from, to] of pairs) for (const agent of agents) {
    const client = trials.filter(t => t.agent === agent);
    const interrupted = client.some(t => t.status === 'unmetered');
    for (const group of ['all', ...study.plan.workloads]) {
      const start = results.length;
      for (const repeat of [0, 1, 2]) {
        const base = client.filter(t => t.arm === from &&
          (!repeat || repeat === t.repeat) && (group === 'all' || t.workload === group));
        const opt = base.map(t => client.find(r => r.arm === to && r.repeat === t.repeat && r.id === t.id));
        const lost = base.filter((t, i) => t.pass && !opt[i].pass).length;
        const gained = opt.filter((t, i) => !base[i].pass && t.pass).length;
        const lostFixes = base.filter((t, i) => t.working && !opt[i].working).length;
        const row = { from, to, agent, group, repeat, lost, gained, lostFixes,
          baseline: summarize(base, study.plan.rates), optimized: summarize(opt, study.plan.rates) };
        const exposure = to === 'receipts' ? row.optimized.automatic : row.optimized.finishes;
        const qualifies = minimum => !interrupted && !lost && !lostFixes && exposure > 0 &&
          ['cost', 'full'].every(key => (savings(row, key) ?? -Infinity) >= minimum - 1e-12);
        results.push({ ...row, threshold: qualifies(0.3), stretch: qualifies(0.5) });
      }
      for (const flag of ['threshold', 'stretch']) {
        results[start][flag] = results.slice(start).every(row => row[flag]);
      }
    }
  }
  return results;
}

export const moduleText = results => 'globalThis.APE_FINISH = [\n' +
  results.map(r => '  ' + JSON.stringify(r)).join(',\n') + '\n];\n';
