import assert from 'node:assert/strict';
import { auditTrial } from '../boundary/report.mjs';
import { matches } from '../../run.mjs';
import { parseFields, copyFields } from '../../../docs/fields/lookup.mjs';

const fields = (object, names) => assert.deepEqual(Object.keys(object).sort(), names.split(' ').sort());
const tuple = (row, length) => assert.ok(Array.isArray(row) && row.length === length);

// screen() runs the approved-file selector. Check its answer again against
// both the original file and the task's expected typed JSON.
export function inspection(routed) {
  return (plan, block, item, row) => {
    if (block.arm !== 'optimized' || !routed.has(item.id)) return auditTrial(plan, block, item, row);
    const route = routed.get(item.id);
    assert.equal(item.workload, 'extraction');
    assert.equal(route.path, item.source);
    assert.equal(parseFields(item.request)?.path, item.source);
    assert.equal(typeof route.text, 'string');
    assert.equal(copyFields(item.request, item.files[item.source]), route.text);
    assert.ok(matches(route.text, item.expected));
    assert.deepEqual(row, { id: item.id, status: 'local', charges: [] });
    return { valid: true, review: false, observed: false, checks: [] };
  };
}

function reviews(items, rows) {
  const grades = new Map();
  assert.ok(Array.isArray(rows));
  for (const [i, g] of rows.entries()) {
    fields(g, 'id task votes');
    assert.equal(g.id, 'R' + (i + 1));
    const workload = items.get(g.task)?.workload;
    assert.ok(['code', 'writing'].includes(workload));
    tuple(g.votes, 3);
    for (const vote of g.votes) assert.match(vote, workload === 'code' ? /^[01]$/ : /^[01]{4}$/);
    const pass = [...g.votes[0]].every((_, n) => g.votes.filter(v => v[n] === '1').length >= 2);
    grades.set(g.id, { task: g.task, pass });
  }
  return grades;
}

function summarize(trials, prices) {
  const charges = trials.flatMap(t => t.charges);
  const unknown = trials.filter(t => t.status === 'unmetered').length;
  const tokens = Object.fromEntries(['input', 'cacheRead', 'cacheWrite', 'output'].map((k, i) =>
    [k, charges.reduce((a, c) => a + c[i], 0)]));
  const bill = rates => unknown ? null : +((Object.entries(tokens)
    .reduce((a, [k, n]) => a + n * rates[k], 0) / 1e6).toFixed(10));
  return {
    attempts: trials.length, passes: trials.filter(t => t.pass).length,
    observed: trials.filter(t => t.observed).length, working: trials.filter(t => t.working).length,
    calls: charges.length, unknown, local: trials.filter(t => t.status === 'local').length,
    automatic: trials.reduce((sum, t) => sum + (t.host?.length ?? 0), 0),
    manual: trials.reduce((sum, t) => sum + t.manual, 0),
    cost: bill(prices), full: bill({ ...prices, cacheRead: prices.input, cacheWrite: prices.input }), ...tokens,
  };
}

export function savings({ baseline: a, optimized: b }, key) {
  if (!a.passes || !b.passes || !a[key] || b[key] === null) return null;
  const price = arm => arm[key] / arm.passes;
  return 1 - price(b) / price(a);
}

// The mix must exercise both features in each repeat. Code needs a host
// check, extraction a local answer. Writing and classification exercise
// the setup alone, so their comparisons need neither.
function covered(group, { automatic, local }) {
  if (group === 'all') return automatic > 0 && local > 0;
  if (group === 'code') return automatic > 0;
  if (group === 'extraction') return local > 0;
  return true;
}

export function verify(study, data, routed) {
  const audit = inspection(routed);
  fields(data, 'plan blocks grades');
  assert.equal(data.plan, study.planSha256);
  tuple(data.blocks, study.blocks.length);
  const items = new Map(study.items.map(t => [t.id, t]));
  const grades = reviews(items, data.grades);
  const seen = new Set(), blocks = new Map();
  for (const [i, { agent, arm, repeat, schedule }] of study.blocks.entries()) {
    const { rows, ...meta } = data.blocks[i];
    assert.deepEqual(meta, { agent, arm, repeat });
    tuple(rows, schedule.length);
    const trials = new Map();
    for (const [j, row] of rows.entries()) {
      const item = items.get(schedule[j].id);
      const facts = audit(study.plan, meta, item, row);
      assert.equal(Object.hasOwn(row, 'review'), facts.review);
      if (facts.review) {
        assert.equal(grades.get(row.review)?.task, item.id);
        seen.add(row.review);
      }
      const pass = facts.valid && (!facts.review || grades.get(row.review).pass);
      trials.set(item.id, { ...row, pass, observed: pass && facts.observed, manual: facts.checks.length });
    }
    assert.equal(trials.size, items.size);
    blocks.set([agent, arm, repeat].join('/'), trials);
  }
  assert.equal(seen.size, grades.size);

  const results = [];
  for (const agent of ['codex', 'claude']) {
    const pairs = [1, 2].flatMap(repeat => {
      const base = blocks.get([agent, 'baseline', repeat].join('/'));
      const opt = blocks.get([agent, 'optimized', repeat].join('/'));
      return study.items.map(({ id, workload }) => ({ repeat, workload, a: base.get(id), b: opt.get(id) }));
    });
    const missing = pairs.some(({ a, b }) => a.status === 'unmetered' || b.status === 'unmetered');
    for (const group of ['all', ...study.plan.workloads]) {
      const subset = pairs.filter(t => group === 'all' || t.workload === group);
      const rows = [0, 1, 2].map(repeat => {
        const sample = subset.filter(t => !repeat || repeat === t.repeat);
        const lost = sample.filter(({ a, b }) => a.pass && !b.pass).length;
        const gained = sample.filter(({ a, b }) => !a.pass && b.pass).length;
        const lostFixes = sample.filter(({ a, b }) => a.working && !b.working).length;
        const row = { agent, group, repeat, lost, gained, lostFixes,
          baseline: summarize(sample.map(t => t.a), study.plan.rates),
          optimized: summarize(sample.map(t => t.b), study.plan.rates) };
        const qualifies = minimum => !missing && !lost && !lostFixes && covered(group, row.optimized) &&
          ['cost', 'full'].every(key => (savings(row, key) ?? -Infinity) >= minimum - 1e-12);
        return { ...row, threshold: qualifies(0.3), stretch: qualifies(0.5) };
      });
      for (const flag of ['threshold', 'stretch']) rows[0][flag] = rows.every(row => row[flag]);
      results.push(...rows);
    }
  }
  return results;
}

export const moduleText = results => 'export const results = [\n' +
  results.map(r => '  ' + JSON.stringify(r)).join(',\n') + '\n];\n';
