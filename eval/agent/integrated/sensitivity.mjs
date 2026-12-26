// A descriptive robustness check on the frozen evidence. Each omission
// removes a whole task from both repeats and setups. Keep actual usage
// for the remaining calls. This cannot simulate a different cache history.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { published } from './evidence.mjs';
import { verify, savings } from './report.mjs';

function without({ study, data, routed }, omitted) {
  const keep = row => row.id !== omitted;
  const subset = {
    ...study, items: study.items.filter(keep),
    blocks: study.blocks.map(b => ({ ...b, schedule: b.schedule.filter(keep) })),
  };
  const rename = new Map();
  const grades = data.grades.filter(g => g.task !== omitted).map((g, i) => {
    const id = 'R' + (i + 1);
    rename.set(g.id, id);
    return { ...g, id };
  });
  const blocks = data.blocks.map(b => ({
    ...b,
    rows: b.rows.filter(keep).map(t => t.review ? { ...t, review: rename.get(t.review) } : t),
  }));
  return verify(subset, { ...data, grades, blocks }, routed);
}

const tokens = arm => arm.input + arm.cacheRead + arm.cacheWrite + arm.output;

export function sensitivity(input) {
  const { study, data, routed } = input;
  const complete = verify(study, data, routed);
  const omissions = study.items.map(({ id }) => ({ id, results: without(input, id) }));
  return ['codex', 'claude'].map(agent => {
    const all = rows => rows.find(r => r.agent === agent && r.group === 'all' && !r.repeat);
    const reference = all(complete);
    const missing = !!(reference.baseline.unknown || reference.optimized.unknown);
    const trials = omissions.map(({ id, results }) => {
      const row = all(results);
      const { baseline: a, optimized: b } = row;
      assert.equal(a.attempts, reference.baseline.attempts - study.plan.repeats);
      assert.equal(b.attempts, a.attempts);
      return {
        id, local: routed.has(id), passes: [a.passes, b.passes],
        tokens: missing ? null : [tokens(a), tokens(b)],
        cost: missing ? null : savings(row, 'cost'),
        full: missing ? null : savings(row, 'full'),
      };
    });
    return { agent, trials };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const { agent, trials } of sensitivity(await published())) {
    console.log(agent, trials.length, 'paired omissions');
    for (const key of ['cost', 'full']) {
      const values = trials.map(t => t[key]).filter(Number.isFinite);
      const percent = v => (100 * v).toFixed(1) + '%';
      console.log(key, values.length, 'defined',
        ...(values.length ? [percent(Math.min(...values)), 'to', percent(Math.max(...values))] : []));
    }
    for (const row of trials.filter(t => t.local)) console.log('Without local task', row);
  }
}
