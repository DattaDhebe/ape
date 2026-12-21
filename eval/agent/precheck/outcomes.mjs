import { verify } from './report.mjs';

// Descriptive breakdown of the frozen score. Keep all paired sessions,
// including any interrupted attempts. All setup costs in this study are zero.
export function outcomes(study, data) {
  const report = verify(study, data);
  const repairs = new Set(study.items.filter(t => t.workload === 'code').map(t => t.id));
  const key = (repeat, id) => repeat + '/' + id;
  for (const band of Object.values(report.results)) {
    for (const [agent, { code }] of Object.entries(band)) {
      if (!code) continue;
      const trials = data.blocks.filter(b => b.agent === agent).flatMap(({ arm, repeat, trials }) =>
        trials.filter(t => repairs.has(t.id)).map(t => ({ ...t, arm, repeat })));
      const standard = new Map(trials.filter(t => t.arm === 'baseline').map(t => [key(t.repeat, t.id), !!t.pass]));
      for (const row of [code, ...code.byRepeat]) {
        for (const arm of ['baseline', 'optimized']) {
          const selected = trials.filter(t => t.arm === arm && (row === code || t.repeat === row.repeat));
          const total = row[arm];
          const bucket = () => ({ tasks: 0, calls: 0, spend: 0 });
          const costs = { correct: bucket(), noSave: bucket(), failedPublic: bucket(), other: bucket(), interrupted: bucket() };
          let gained = 0, lost = 0;
          for (const t of selected) {
            const reference = standard.get(key(t.repeat, t.id));
            if (t.pass && !reference) gained++;
            if (!t.pass && reference) lost++;
            const group = t.status === 'unmetered' ? costs.interrupted : t.pass ? costs.correct :
              t.publicPassed === null ? costs.noSave : t.publicPassed ? costs.other : costs.failedPublic;
            group.tasks++;
            group.calls += t.calls.length;
            for (const charge of t.calls) {
              group.spend += charge.extraCost + Object.entries(code.rates)
                .reduce((sum, [name, rate]) => sum + charge[name] * rate, 0) / 1e6;
            }
          }
          const sum = field => Object.values(costs).reduce((n, r) => n + r[field], 0);
          if (sum('tasks') !== total.attempts || sum('calls') !== total.calls ||
              Math.abs(sum('spend') - total.variableCost) > 1e-12 || costs.correct.tasks !== total.first ||
              total.first !== row.baseline.first + gained - lost) throw new Error('Unreconciled repair outcomes.');
          Object.assign(total, { costs, gained, lost });
        }
      }
    }
  }
  return report;
}
