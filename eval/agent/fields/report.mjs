import assert from 'node:assert/strict';
import { auditTrial } from '../boundary/report.mjs';
import { matches } from '../../run.mjs';
import { parseFields, copyFields } from '../../../docs/fields/pick.mjs';
import { charges as interruptedCharges } from './recovery.mjs';

const fields = (object, names) => assert.deepEqual(Object.keys(object).sort(), names.split(' ').sort());
const tuple = (row, length) => assert.ok(Array.isArray(row) && row.length === length);
const incomplete = t => t.status === 'unmetered' || t.status === 'interrupted';

// Rerun the real approved-file selector once per inventory in screen().
// Confirm each result independently here, without emulating a provider call.
export function inspection(routed) {
  return (plan, block, item, row) => {
    if (row.status === 'interrupted') {
      assert.equal(block.agent, 'claude');
      assert.equal(block.arm, 'baseline');
      assert.equal(block.repeat, 2);
      assert.equal(item.id, 'fields-code-02');
      assert.deepEqual(row, { id: item.id, status: 'interrupted', charges: interruptedCharges });
      return { valid: false, review: false, observed: false, checks: [] };
    }
    const route = block.arm === 'optimized' && routed.get(item.id);
    if (!route) {
      assert.notEqual(row.status, 'local');
      // Both setups use the same manual reporting mode. No automatic tests.
      return auditTrial(plan, { ...block, arm: 'baseline' }, item, row);
    }
    assert.equal(item.workload, 'extraction');
    assert.equal(route.path, item.source);
    assert.equal(parseFields(item.request)?.path, item.source);
    assert.equal(copyFields(item.request, item.files[item.source]), route.text);
    assert.ok(matches(route.text, item.expected));
    assert.deepEqual(row, { id: item.id, status: 'local', charges: [] });
    return { valid: true, review: false, observed: false, checks: [] };
  };
}

function summarize(trials, prices) {
  const charges = trials.flatMap(t => t.charges);
  const unknown = trials.filter(incomplete).length;
  const tokens = Object.fromEntries(['input', 'cacheRead', 'cacheWrite', 'output'].map((k, i) =>
    [k, charges.reduce((a, c) => a + c[i], 0)]));
  const bill = rates => unknown ? null : +((Object.entries(tokens)
    .reduce((a, [k, n]) => a + n * rates[k], 0) / 1e6).toFixed(10));
  return {
    attempts: trials.length, passes: trials.filter(t => t.pass).length,
    observed: trials.filter(t => t.observed).length, working: trials.filter(t => t.working).length,
    calls: charges.length, unknown, local: trials.filter(t => t.status === 'local').length,
    manual: trials.reduce((sum, t) => sum + t.manual, 0),
    cost: bill(prices), full: bill({ ...prices, cacheRead: prices.input, cacheWrite: prices.input }), ...tokens,
  };
}

export function savings({ baseline: a, optimized: b }, key) {
  if (!a.passes || !b.passes || !a[key] || b[key] === null) return null;
  const price = arm => arm[key] / arm.passes;
  return 1 - price(b) / price(a);
}

export function verify(study, data, routed) {
  const audit = inspection(routed);
  fields(data, 'plan blocks grades');
  assert.equal(data.plan, study.planSha256);
  tuple(data.blocks, study.blocks.length);
  const byId = new Map(study.items.map(t => [t.id, t]));
  const grades = new Map(), seen = new Set();
  assert.ok(Array.isArray(data.grades));
  for (const [i, g] of data.grades.entries()) {
    fields(g, 'id task votes');
    assert.equal(g.id, 'R' + (i + 1));
    const workload = byId.get(g.task)?.workload;
    assert.ok(['code', 'writing'].includes(workload));
    tuple(g.votes, 3);
    for (const vote of g.votes) assert.match(vote, workload === 'code' ? /^[01]$/ : /^[01]{4}$/);
    const pass = [...g.votes[0]].every((_, n) => g.votes.filter(v => v[n] === '1').length >= 2);
    grades.set(g.id, { task: g.task, pass });
  }

  const trials = [];
  for (const [i, { agent, arm, repeat, schedule }] of study.blocks.entries()) {
    const { rows, ...meta } = data.blocks[i];
    assert.deepEqual(meta, { agent, arm, repeat });
    tuple(rows, schedule.length);
    for (const [j, row] of rows.entries()) {
      const item = byId.get(schedule[j].id);
      const facts = audit(study.plan, meta, item, row);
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
  assert.equal(seen.size, grades.size);
  const results = [];
  for (const agent of ['codex', 'claude']) {
    const interrupted = trials.some(t => t.agent === agent && incomplete(t));
    for (const group of ['all', ...study.plan.workloads]) {
      const start = results.length;
      for (const repeat of [0, 1, 2]) {
        const base = trials.filter(t => t.agent === agent && t.arm === 'baseline' &&
          (!repeat || repeat === t.repeat) && (group === 'all' || t.workload === group));
        const opt = base.map(t => trials.find(r => r.agent === agent && r.arm === 'optimized' &&
          r.repeat === t.repeat && r.id === t.id));
        const lost = base.filter((t, i) => t.pass && !opt[i].pass).length;
        const gained = opt.filter((t, i) => t.pass && !base[i].pass).length;
        const lostFixes = base.filter((t, i) => t.working && !opt[i].working).length;
        const row = { agent, group, repeat, lost, gained, lostFixes,
          baseline: summarize(base, study.plan.rates), optimized: summarize(opt, study.plan.rates) };
        const qualifies = minimum => !interrupted && !lost && !lostFixes && row.optimized.local >= 3 &&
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

export const moduleText = results => 'export const results = [\n' +
  results.map(r => '  ' + JSON.stringify(r)).join(',\n') + '\n];\n';
