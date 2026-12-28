import assert from 'node:assert/strict';
import { record as score, verify as check } from '../suite-feedback/report.mjs';

function isSave(a) {
  return a.tool === 'write_file' && a.ok === true;
}

// Do not relax the original two-suite grader. Reconcile the new receipt
// column separately and pass the original schema to the original checks.
function project(study, blocks) {
  return blocks.map((block, i) => {
    const { arm } = study.blocks[i];
    return { ...block, trials: block.trials.map(trial => {
      if (trial.status === 'unmetered') return trial;
      const seen = new Map();
      const tools = trial.tools.map(action => {
        if (!isSave(action)) return action;
        const { noteAt, ...rest } = action;
        assert.ok(noteAt === null || (arm !== 'baseline' && Number.isSafeInteger(noteAt) &&
          noteAt === action.at + 1 && noteAt <= trial.calls.length), 'Unverified post-edit reminder.');
        if (seen.has(action.at)) assert.equal(seen.get(action.at), noteAt);
        seen.set(action.at, noteAt);
        return rest;
      });
      return { ...trial, tools };
    }) };
  });
}

export async function record(study, blocks, panel) {
  const data = await score(study, project(study, blocks), panel);
  for (const [i, b] of data.blocks.entries()) {
    for (const [j, t] of b.trials.entries()) {
      if (!t.tools) continue;
      for (const [k, a] of t.tools.entries()) {
        if (isSave(a)) a.noteAt = blocks[i].trials[j].tools[k].noteAt;
      }
    }
  }
  verify(study, data);
  return data;
}

export function verify(study, data) {
  const results = check(study, { ...data, blocks: project(study, data.blocks) });
  // Include all attempts for the mixed workload gate as well as every
  // workload gate. A warm cache can propagate an earlier interruption.
  const agents = Object.keys(study.plan.agents);
  const mixed = [];
  for (const [band, cost] of [['observed', study.plan.rates], ['cold', {
    ...study.plan.rates, cacheRead: study.plan.rates.input, cacheWrite: study.plan.rates.input,
  }]]) {
    for (const agent of agents) {
      for (const repeat of [0, 1, 2]) {
        const groups = data.blocks.filter(b => b.agent === agent && (!repeat || b.repeat === repeat));
        const ids = new Set(study.items.filter(t => t.workload === 'code').map(t => t.id));
        const byArm = {};
        for (const arm of ['baseline', 'counts', 'optimized']) {
          const rows = groups.filter(b => b.arm === arm).sort((a, b) => a.repeat - b.repeat).flatMap(b => b.trials);
          const calls = rows.flatMap(t => t.calls);
          const count = field => calls.reduce((n, c) => n + c[field], 0);
          const input = count('input'), cacheRead = count('cacheRead'), cacheWrite = count('cacheWrite'), output = count('output');
          const tokens = input + output + cacheRead + cacheWrite;
          const spend = (input * cost.input + cacheRead * cost.cacheRead + cacheWrite * cost.cacheWrite +
            output * cost.output) / 1e6 + count('extraCost');
          const passes = rows.filter(t => t.pass).length;
          const unknown = rows.filter(t => t.status === 'unmetered').length;
          const working = rows.filter(t => t.executable).length;
          const received = t => t.tools?.some(a => isSave(a) && a.noteAt !== null);
          const reminded = rows.filter(received);
          assert.ok(reminded.every(t => ids.has(t.id)));
          const attempts = rows.length;
          const notices = rows.flatMap(t => t.tools ?? []).filter(a => isSave(a) && a.noteAt !== null).length;
          byArm[arm] = { rows, attempts, passes, unknown, working, tokens, spend, calls: calls.length,
            reminders: notices, reminded: reminded.length,
            costPerSuccess: passes && !unknown ? spend / passes : null };
        }
        for (const [before, after, pair] of [['baseline', 'counts', 'guide'], ['baseline', 'optimized', 'main'],
          ['counts', 'optimized', 'change']]) {
          const { rows: left, ...a } = byArm[before];
          const { rows: right, ...b } = byArm[after];
          assert.deepEqual(left.map(t => t.id), right.map(t => t.id));
          const lost = left.filter((t, i) => t.pass && !right[i].pass).length;
          const gained = right.filter((t, i) => t.pass && !left[i].pass).length;
          const savings = a.costPerSuccess && b.costPerSuccess != null ? 1 - b.costPerSuccess / a.costPerSuccess : null;
          const meets = savings !== null && savings >= 0.3 - 8 * Number.EPSILON && !lost && b.working >= a.working;
          mixed.push({ pair, band, agent, repeat, before: a, after: b, lost, gained, savings, meets });
        }
      }
    }
  }
  const qualifies = (key, result) => agents.every(agent => result.qualifies[agent]) &&
    mixed.filter(r => r.pair === key).every(r => r.meets);
  const reminder = qualifies('guide', results.guide);
  const combined = qualifies('main', results) && qualifies('change', results.change);
  return { results, mixed, reminder, combined };
}
