// Descriptive checks after grading. Keep the primary paired decision unchanged.
import { pathToFileURL } from 'node:url';
import { score } from '../score.mjs';
import { protocol, source } from './run.mjs';
import { verify } from './report.mjs';

export async function repairSensitivity() {
  const study = await protocol();
  const data = JSON.parse(await source('evidence.json'));
  verify(study, data);
  const ids = study.items.filter(t => t.workload === 'code').map(t => t.id);
  const { rates, uses, repeats } = study.plan;
  const rows = [];
  for (const { agent, repeat, arm, trials } of data.blocks) {
    if (agent !== 'claude' || arm === 'baseline') continue;
    for (const t of trials.filter(t => ids.includes(t.id))) {
      if (t.status === 'unmetered') throw new Error('Incomplete usage in the guide or preview repairs.');
      const sum = k => t.calls.reduce((n, c) => n + c[k], 0);
      rows.push({
        id: t.id, repeat, arm: arm === 'counts' ? 'baseline' : 'optimized',
        first: t.pass, success: t.pass, sent: t.tools.filter(a => a.preview).length,
        input: sum('input'), output: sum('output'), cacheRead: sum('cacheRead'),
        cacheWrite: sum('cacheWrite'), extraCost: sum('extraCost'),
      });
    }
  }
  const setup = { baseline: 0, optimized: 0 };
  function compare(omit, fee) {
    const selected = rows.filter(r => r.id !== omit).map(r => ({ ...r, extraCost: r.extraCost + fee * r.sent }));
    const plan = { uses, repeats, setup, ids: ids.filter(id => id !== omit) };
    const summary = prices => {
      const s = score({ ...plan, rates: prices }, selected);
      return { savings: s.savings, repeats: s.byRepeat.map(r => r.savings) };
    };
    const passes = arm => selected.filter(r => r.arm === arm && r.first).length;
    return {
      omit, fee, guide: passes('baseline'), preview: passes('optimized'),
      discounted: summary(rates), full: summary({ ...rates, cacheRead: rates.input, cacheWrite: rates.input }),
    };
  }
  return [...[0, 0.001, 0.005].map(f => compare(null, f)), ...ids.map(id => compare(id, 0))];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pct = s => s === null ? 'undefined' : (100 * s).toFixed(1) + '%';
  const display = s => [s.savings, ...s.repeats].map(pct).join(' / ');
  console.log('Claude Code repairs with the guide. Savings per pass overall / repeat 1 / repeat 2.');
  console.log('Reprice the recorded calls or omit a project from both repeats. No cache simulation or new trials.');
  console.table((await repairSensitivity()).map(r => ({
    omitted: r.omit ?? 'none', fee: r.fee, guide: r.guide, preview: r.preview,
    discount: display(r.discounted), full: display(r.full),
  })));
}
