import { pathToFileURL } from 'node:url';
import { frozen } from './evidence.mjs';
import { verify } from './report.mjs';
import { source } from './run.mjs';

const pairs = ['map', 'combined', 'role'];
const counts = ({ attempts, first, inline, inlinePassed, fileTasks, filePassed, unknownCalls }) =>
  ({ attempts, first, inline, inlinePassed, fileTasks, filePassed, unknownCalls });

// Keep the pooled costs per success from the scorer. Averaging repeat
// percentages would give different weights to failures and to higher bills.
function describe(reports, agent, workload) {
  const group = (pair, price) => reports[pair].results[price][agent][workload];
  const { baseline, optimized } = group('combined', 'observed');
  const map = group('map', 'observed').optimized;
  const savings = Object.fromEntries(pairs.map(pair => [pair, {
    observed: group(pair, 'observed').savings, cold: group(pair, 'cold').savings,
  }]));
  return { agent, workload, baseline: counts(baseline), map: counts(map), optimized: counts(optimized), savings };
}

export function matched(study, data) {
  if (study.plan.repeats !== 4) throw new Error('Expected the four-repeat map study.');
  verify(study, data);

  // Temporary paths changed during both clients' fourth repeat. Exclude
  // that entire repeat for both clients and all setups, regardless of grade.
  const repeats = [1, 2, 3];
  const keep = block => repeats.includes(block.repeat);
  const plan = { ...study.plan, repeats: repeats.length };
  const schedule = { ...study, plan, blocks: study.blocks.filter(keep) };
  const blocks = structuredClone(data.blocks.filter(keep));
  const reviews = [], indices = new Map();
  for (const { trials } of blocks) for (const trial of trials) {
    if (trial.review === undefined) continue;
    if (!indices.has(trial.review)) {
      indices.set(trial.review, reviews.length);
      reviews.push(data.reviews[trial.review]);
    }
    trial.review = indices.get(trial.review);
  }

  const reports = verify(schedule, { blocks, reviews });
  const rows = Object.keys(plan.agents).flatMap(agent =>
    plan.workloads.map(workload => describe(reports, agent, workload)));
  return { repeats, rows };
}

export async function sensitivity() {
  return matched(await frozen(), JSON.parse(await source('evidence.json')));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { rows } = await sensitivity();
  const percent = x => x === null ? 'undefined' : (100 * x).toFixed(1) + '%';
  const passes = t => t.first + '/' + t.attempts + (t.inline ?
    ' (inline ' + t.inlinePassed + '/' + t.inline + ', file ' + t.filePassed + '/' + t.fileTasks + ')' :
    ' (file only)') + (t.unknownCalls ? ' unmetered ' + t.unknownCalls : '');
  console.log('Descriptive sensitivity analysis of repeats 1–3 for both clients.');
  console.log('Excluding repeat 4 after a path change leaves setup order and cold starts unbalanced.');
  console.log('First passes by setup, then savings per success at discounted and full input prices.');
  console.log('Savings compare Standard to Map, Standard to Map + role, then Map to Map + role.');
  if (rows.some(r => r.baseline.unknownCalls || r.map.unknownCalls || r.optimized.unknownCalls)) {
    console.log('Unmetered calls leave affected bills undefined and break cache matching across workloads.');
  }
  for (const { agent, workload, baseline, map, optimized, savings } of rows) {
    console.log(agent, workload, 'Standard', passes(baseline), 'Map', passes(map), 'Map + role', passes(optimized));
    for (const price of ['observed', 'cold']) {
      console.log(' ', price === 'observed' ? 'discounted' : 'full input',
        ...pairs.map(pair => percent(savings[pair][price])));
    }
  }
}
