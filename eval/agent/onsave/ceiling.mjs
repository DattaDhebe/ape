// Retrospective sensitivity analysis. No client is stopped by this script.
import { pathToFileURL } from 'node:url';
import { history } from './retries.mjs';
import { protocol, source } from './run.mjs';
import { verify } from './report.mjs';

export function removable(trial) {
  if (trial.status === 'unmetered') throw new Error('Incomplete billing.');
  if (history(trial).bucket !== 'repeated') return [];
  const checks = trial.tools.filter(a => a.checked);
  if (trial.pass || checks.some(a => a.checked !== 'fail') || !checks[0]?.received ||
      !Number.isSafeInteger(trial.shownAt) || trial.shownAt < 2 || trial.shownAt > trial.calls.length) {
    throw new Error('Expected only failed checks with a known first receipt.');
  }
  // shownAt is one-based. The first receipt goes into the NEXT inference.
  // Waive even that call, retaining the one that generated the first edit.
  return trial.calls.slice(trial.shownAt - 1);
}

export function ceiling(study, data) {
  const { results } = verify(study, data);
  const rows = [];
  for (const [price, clients] of Object.entries(results)) {
    for (const [agent, { code }] of Object.entries(clients)) {
      for (const group of [code, ...code.byRepeat]) {
        const trials = data.blocks.filter(b => b.agent === agent && b.arm === 'optimized' &&
          (group === code || group.repeat === b.repeat)).flatMap(b => b.trials.filter(t => t.id.includes('-code-')));
        const { baseline, optimized } = group;
        if (!baseline.costPerSuccess || !optimized.costPerSuccess || optimized.setup || baseline.setup ||
            trials.length !== optimized.attempts) throw new Error('Need complete measurements with zero setup fees.');
        const tail = trials.flatMap(removable);
        const waived = tail.reduce((sum, call) => sum + call.extraCost + Object.entries(code.rates)
          .reduce((n, [k, rate]) => n + rate * call[k], 0) / 1e6, 0);
        const retained = optimized.variableCost - waived;
        const floor = retained / optimized.success;
        const best = 1 - floor / baseline.costPerSuccess;
        rows.push({ agent, price, repeat: group.repeat ?? 'both', calls: tail.length,
          waived, retained, floor, best, measured: group.savings });
      }
    }
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = ceiling(await protocol(), JSON.parse(await source('evidence.json')));
  console.table(rows.map(({ agent, price, repeat, calls, waived, floor, best, measured }) =>
    ({ agent, price, repeat, calls, waived: waived.toFixed(6), floor: floor.toFixed(6),
      estimated: (100 * measured).toFixed(1) + '%', ceiling: (100 * best).toFixed(1) + '%' })));
}
