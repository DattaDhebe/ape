// Secondary diagnostics on the complete frozen comparison. Do not refit
// the selector or replace any attempt. Never print a request or response.
import { pathToFileURL } from 'node:url';
import coverage from '../../../docs/compare/coverage.js';
import { protocol, source } from './run.mjs';
import { verify } from './report.mjs';
import { selection } from './policy.mjs';

const sum = (list, project) => list.reduce((n, t) => n + project(t), 0);
const tokens = c => c.input + c.cacheRead + c.cacheWrite;
// Price the aggregate counters once, just as the primary scorer and
// dashboard do. Summing fractional call prices can change display rounding.
const units = ['input', 'cacheRead', 'cacheWrite', 'output'];
function charge(calls, rates) {
  return sum(calls, c => c.extraCost) + sum(units, k => sum(calls, c => c[k]) * rates[k]) / 1e6;
}

function totals(attempts, rates) {
  const calls = attempts.flatMap(t => t.calls);
  const opening = attempts.flatMap(t => t.calls.slice(0, 1));
  const later = attempts.flatMap(t => t.calls.slice(1));
  return {
    tasks: attempts.length, passed: attempts.filter(t => t.pass).length,
    unknown: attempts.filter(t => t.status === 'unmetered').length,
    calls: calls.length, spend: charge(calls, rates),
    checks: sum(attempts, t => t.tools?.filter(a => a.tool === 'check').length ?? 0),
    ...Object.fromEntries([...units, 'extraCost'].map(key =>
      [key, sum(calls, c => c[key])])),
    opening: charge(opening, rates), later: charge(later, rates),
    openingInput: sum(opening, tokens), laterInput: sum(later, tokens),
    openingHits: sum(opening, c => c.cacheRead), laterHits: sum(later, c => c.cacheRead),
  };
}

// Group both arms by the decision the candidate would make on that request.
// Reset positions are from the planned schedule. An interruption can cause
// additional restarts, so withhold reset comparisons for affected repeats.
export async function effects() {
  const study = await protocol();
  const data = JSON.parse(await source('evidence.json'));
  const { results } = verify(study, data);
  const tasks = new Map(study.items.map(t => [t.id, t]));
  const diagnostics = [];
  for (const agent of Object.keys(study.plan.agents)) {
    const rows = data.blocks.filter(b => b.agent === agent).flatMap(({ arm, repeat, trials }) =>
      trials.map((t, i) => {
        const item = tasks.get(t.id);
        return { ...t, arm, repeat, workload: item.workload, reset: i % study.plan.coldEvery === 0,
          selected: selection(agent, 'optimized', item).topic !== null };
      }));
    for (const price of ['observed', 'cold']) {
      const rates = price === 'observed' ? study.plan.rates :
        { ...study.plan.rates, cacheRead: study.plan.rates.input, cacheWrite: study.plan.rates.input };
      for (const workload of study.plan.workloads) {
        const g = results[price][agent][workload];
        for (const section of [g, ...g.byRepeat]) {
          const repeat = section === g ? null : section.repeat;
          const block = rows.filter(t => repeat === null || t.repeat === repeat);
          const interrupted = block.some(t => t.status === 'unmetered');
          const comparison = { agent, workload, price, repeat, interrupted };
          for (const arm of ['baseline', 'optimized']) {
            const subset = block.filter(t => t.workload === workload && t.arm === arm);
            const total = totals(subset, rates);
            const reported = section[arm];
            if (total.tasks !== reported.attempts || total.passed !== reported.first ||
                Math.abs(total.spend - reported.variableCost) > 1e-10 || reported.setup !== 0) {
              throw new Error('Usage or decisions disagree with primary results.');
            }
            comparison[arm] = {
              total, selected: totals(subset.filter(t => t.selected), rates),
              fallback: totals(subset.filter(t => !t.selected), rates),
              coldStart: interrupted ? null : totals(subset.filter(t => t.reset), rates),
              subsequent: interrupted ? null : totals(subset.filter(t => !t.reset), rates),
            };
          }
          const { total, selected } = comparison.baseline;
          comparison.ideal = interrupted ? null : coverage({
            tasks: total.tasks, passed: total.passed, spend: total.spend,
            selected: selected.tasks, selectedPassed: selected.passed, selectedSpend: selected.spend,
            uses: study.plan.uses, baselineSetup: 0, optimizedSetup: 0,
          });
          diagnostics.push(comparison);
        }
      }
    }
  }
  return diagnostics;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(await effects(), null, 2));
}
