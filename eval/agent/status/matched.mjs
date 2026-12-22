// Descriptive checks on the frozen results. Never change the study decision.
// Match by task and repeat even when execution order differs. Hold out both
// repeats of one project at a time without generating or repricing any calls.
import { pathToFileURL } from 'node:url';
import { protocol, source } from './run.mjs';
import { verify } from './report.mjs';

const arms = ['baseline', 'optimized'];

function matched(blocks, agent, workload) {
  const pairs = new Map();
  for (const { agent: client, arm, repeat, trials } of blocks) {
    if (agent !== client) continue;
    for (const t of trials) {
      if (!t.id.startsWith('suite-' + workload + '-')) continue;
      const key = repeat + '/' + t.id;
      if (!pairs.has(key)) pairs.set(key, { id: t.id, repeat });
      const pair = pairs.get(key);
      if (pair[arm]) throw new Error('Duplicate arm in pair.');
      pair[arm] = t;
    }
  }
  const rows = [...pairs.values()];
  if (!rows.length || rows.some(pair => arms.some(arm => !pair[arm]))) throw new Error('Incomplete pairs.');
  return rows;
}

function savings(pairs, rates) {
  const costs = arms.map(arm => {
    const trials = pairs.map(pair => pair[arm]);
    const correct = trials.filter(t => t.pass).length;
    if (!correct || trials.some(t => t.status === 'unmetered')) return null;
    const total = trials.flatMap(t => t.calls).reduce((sum, c) =>
      sum + c.extraCost + (c.input * rates.input + c.output * rates.output +
        c.cacheRead * rates.cacheRead + c.cacheWrite * rates.cacheWrite) / 1e6, 0);
    return total / correct;
  });
  return costs[0] && costs[1] !== null ? 1 - costs[1] / costs[0] : null;
}

export async function compare() {
  const study = await protocol();
  const data = JSON.parse(await source('evidence.json'));
  const report = verify(study, data);
  const sensitivity = [];
  for (const [agent, groups] of Object.entries(report.results.observed)) {
    for (const workload of Object.keys(groups)) {
      const pairs = matched(data.blocks, agent, workload);
      const ids = [...new Set(pairs.map(p => p.id))].sort();
      for (const [price, band] of Object.entries(report.results)) {
        const g = band[agent][workload];
        const rates = price === 'observed' ? study.plan.rates :
          { input: 1, cacheRead: 1, cacheWrite: 1, output: 4 };
        for (const row of [g, ...g.byRepeat]) {
          const sample = pairs.filter(p => g === row || row.repeat === p.repeat);
          const shared = sample.filter(p => p.baseline.pass && p.optimized.pass).length;
          for (const arm of arms) {
            const r = row[arm];
            if (r.attempts !== sample.length || r.setup !== 0 ||
                r.first !== sample.filter(p => p[arm].pass).length) throw new Error('Pair totals disagree.');
            r.only = r.first - shared;
          }
        }
        for (const omitted of ids) {
          const sample = pairs.filter(p => p.id !== omitted);
          sensitivity.push({ agent, workload, price, omitted,
            passes: arms.map(arm => sample.filter(p => p[arm].pass).length),
            savings: savings(sample, rates) });
        }
      }
    }
  }
  return { report, sensitivity };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { report, sensitivity } = await compare();
  for (const [agent, groups] of Object.entries(report.results.observed)) {
    for (const [workload, row] of Object.entries(groups)) {
      console.log(agent, workload, 'standard only', row.baseline.only, 'reminders only', row.optimized.only);
    }
  }
  for (const { agent, workload, price, omitted, passes, savings } of sensitivity) {
    console.log(agent, workload, price, 'omit', omitted, 'passes', ...passes,
      'savings', savings === null ? 'undefined' : (savings * 100).toFixed(1) + '%');
  }
}
