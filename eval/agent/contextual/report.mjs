import { isDeepStrictEqual as same } from 'node:util';
import { record as grade, verify as validate } from '../grounded/report.mjs';
import { score } from '../score.mjs';
import { setup } from './prepare.mjs';

const known = t => t.status !== 'unmetered';
const arms = ['baseline', 'counts', 'optimized'];
const sides = ['baseline', 'optimized'];
const sum = (rows, test) => rows.reduce((n, r) => n + Number(test(r)), 0);

// Ask the frozen grader for independent answer grades. Both public files
// are candidates, so the host never grants credit from its single-file
// flag. Enforce receipt separately below, without inventing a tool call.
const grading = study => ({ ...study, items: study.items.map(t => t.source ? { ...t, inline: true } : t) });

function check(t, item, arm) {
  const { delivery, lookup, ...rest } = t;
  if (!item || t.id !== item.id || !same(delivery, setup(arm, item).delivery) ||
      (delivery && !item.source) || (lookup !== null && (!item.source ||
      !['read_file', 'search'].includes(lookup?.tool) || !Number.isSafeInteger(lookup.turn) ||
      lookup.turn < 2 || lookup.turn > t.calls.length ||
      !t.tools.some(a => a.tool === lookup.tool && a.ok && a.bytes && a.at < lookup.turn) ||
      !same(lookup, { tool: lookup.tool, turn: lookup.turn })))) throw new Error('Invalid document receipt.');
  return rest;
}

function project(study, data, scored) {
  const items = new Map(study.items.map(t => [t.id, t]));
  return data.map((b, i) => {
    const { arm, schedule } = study.blocks[i];
    const trials = b.trials.map((t, j) => {
      if (!known(t)) return t;
      const item = items.get(schedule[j].id);
      const raw = check(t, item, arm);
      if (scored && item.source) {
        const correct = t.status === 'complete' && t.grade === true;
        if (t.pass !== (correct && !!(t.delivery || t.lookup))) throw new Error('Unverified document pass.');
        raw.pass = correct;
      }
      return raw;
    });
    return { ...b, trials };
  });
}

export async function record(study, runs, panel) {
  const result = await grade(grading(study), project(study, runs, false), panel);
  const required = new Set(study.items.filter(t => t.source).map(t => t.id));
  for (const [i, b] of result.blocks.entries()) for (const [j, t] of b.trials.entries()) {
    if (!known(t)) continue;
    const { delivery, lookup } = runs[i].trials[j];
    Object.assign(t, { delivery, lookup });
    if (required.has(t.id)) t.pass &&= !!(delivery || lookup);
  }
  verify(study, result);
  return result;
}

function compare(study, blocks, pair, rates, workload) {
  const { uses, repeats } = study.plan;
  const ids = study.items.filter(item => !workload || item.workload === workload).map(t => t.id);
  const rows = blocks.filter(b => pair.includes(b.arm)).flatMap(b => b.trials.filter(t => ids.includes(t.id)).map(t => ({
    ...t, arm: sides[pair.indexOf(b.arm)], repeat: b.repeat,
    first: known(t) && t.pass, success: known(t) && t.pass,
    ...Object.fromEntries(['input', 'output', 'cacheRead', 'cacheWrite', 'extraCost'].map(k =>
      [k, sum(t.calls, c => c[k])])),
  })));
  const report = score({ uses, repeats, ids, rates, setup: { baseline: 0, optimized: 0 } }, rows);
  for (const r of [report, ...report.byRepeat]) {
    const interrupted = blocks.some(b => pair.includes(b.arm) && (!r.repeat || b.repeat === r.repeat) &&
      b.trials.some(t => !known(t)));
    const [left, right] = sides.map(s => {
      const items = rows.filter(t => t.arm === s && (!r.repeat || t.repeat === r.repeat))
        .sort((x, y) => x.repeat - y.repeat || x.id.localeCompare(y.id));
      const side = r[s];
      Object.assign(side, {
        calls: sum(items, t => t.calls.length), unknown: sum(items, t => !known(t)),
        working: sum(items, t => !!t.executable), delivered: sum(items, t => !!t.delivery),
        consulted: sum(items, t => !!t.lookup), limits: sum(items, t => t.status === 'limit'),
      });
      if (side.unknown) {
        side.costPerSuccess = side.projectedCost = r.savings = null;
        side.variableCostIsMinimum = true;
      }
      return items;
    });
    r.lost = left.filter((t, i) => t.first && !right[i].first).length;
    r.gained = left.filter((t, i) => !t.first && right[i].first).length;
    if (r.lost) r.reasons.push('A matched first pass was lost.');
    if (r.optimized.working < r.baseline.working) r.reasons.push('Fewer working repairs.');
    if (interrupted) r.reasons.push('Interrupted cache history.');
    if (pair[1] === 'optimized' && !r.optimized.delivered) r.reasons.push('No documents supplied.');
    r.inconclusive = !!r.inconclusive || interrupted || r.savings === null ||
      pair[1] === 'optimized' && !r.optimized.delivered;
    r.meetsTarget = !r.inconclusive && !r.reasons.length;
  }
  if (report.byRepeat.some(r => r.inconclusive || r.meetsTarget !== report.meetsTarget)) report.inconclusive = true;
  report.meetsTarget &&= !report.inconclusive && report.byRepeat.every(r => r.meetsTarget);
  return report;
}

export function verify(study, data) {
  if (!same(Object.keys(data).sort(), ['blocks', 'reviews'])) throw new Error('Unexpected public fields.');
  validate(grading(study), { ...data, blocks: project(study, data.blocks, true) });
  const { plan } = study;
  const pairs = { combined: [arms[0], arms[2]], installed: [arms[0], arms[1]], reference: [arms[1], arms[2]] };
  const output = {};
  for (const [name, pair] of Object.entries(pairs)) {
    const results = {}, qualifies = {};
    for (const [price, rates] of Object.entries({ observed: plan.rates,
      cold: { ...plan.rates, cacheRead: plan.rates.input, cacheWrite: plan.rates.input } })) {
      const group = results[price] = {};
      for (const client of Object.keys(plan.agents)) {
        const blocks = data.blocks.filter(b => b.agent === client);
        group[client] = Object.fromEntries([...plan.workloads, 'all'].map(key =>
          [key, compare(study, blocks, pair, rates, key === 'all' ? null : key)]));
        qualifies[client] = (qualifies[client] ?? true) && (name === 'installed' || plan.selection.safeForComparison) &&
          plan.workloads.every(key => group[client][key].meetsTarget);
      }
    }
    output[name] = { results, qualifies };
  }
  return output;
}
