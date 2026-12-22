// Secondary description of the frozen comparison. Group by the suite
// assigned before inference, including tasks where no report was consumed.
// These slices cannot qualify a setup or replace the full-workload decision.
import { pathToFileURL } from 'node:url';
import { protocol, source } from './run.mjs';
import { verify } from './report.mjs';

const sum = (list, value) => list.reduce((n, t) => n + value(t), 0);
const saved = t => t.tool === 'write_file' && t.ok;
const passed = t => t.tool === 'check' && t.received && t.ok;
const failed = t => t.tool === 'check' && t.received && !t.ok;
function counts(trials, rates) {
  const calls = trials.flatMap(t => t.calls);
  const n = test => trials.filter(test).length;
  const unknown = n(t => t.status === 'unmetered');
  const cost = c => (c.input * rates.input + c.output * rates.output + c.cacheRead * rates.cacheRead +
    c.cacheWrite * rates.cacheWrite) / 1e6 + c.extraCost;
  const spend = sum(calls, cost);
  const first = n(t => t.pass);
  const working = trials.filter(t => t.status === 'complete' && t.executable);
  const before = t => Number(t.id.at(-1)) % 2 === 0 ||
    t.tools.slice(0, t.tools.findIndex(saved)).some(failed);
  const after = t => t.tools.slice(t.tools.findLastIndex(saved) + 1).some(passed);
  return {
    tasks: trials.length, first, unknown, calls: calls.length,
    tokens: sum(calls, c => c.input + c.output + c.cacheRead + c.cacheWrite),
    openingTokens: sum(trials.filter(t => t.calls.length), t => {
      const c = t.calls[0];
      return c.input + c.cacheRead + c.cacheWrite;
    }),
    spend, perPass: !unknown && first ? spend / first : null,
    received: n(t => t.tools?.some(a => a.received)),
    working: working.length,
    missedBefore: working.filter(t => !before(t)).length,
    missedAfterOnly: working.filter(t => before(t) && !after(t)).length,
    publicOnly: n(t => t.status === 'complete' && t.publicPassed && !t.executable),
  };
}

function pair(trials, rates) {
  const arm = name => counts(trials.filter(t => t.arm === name), rates);
  const baseline = arm('baseline'), optimized = arm('optimized');
  const savings = baseline.perPass && optimized.perPass ? 1 - optimized.perPass / baseline.perPass : null;
  return { baseline, optimized, savings };
}

export function breakdown(study, data) {
  const { results } = verify(study, data);
  const all = data.blocks.flatMap(({ arm, agent, repeat, trials }) =>
    trials.map(t => ({ ...t, arm, agent, repeat })));
  const output = [];
  for (const [price, band] of Object.entries(results)) {
    const rates = price === 'observed' ? study.plan.rates : { ...study.plan.rates, cacheRead: 1, cacheWrite: 1 };
    for (const [agent, workloads] of Object.entries(band)) {
      for (const [workload, group] of Object.entries(workloads)) {
        const projects = study.items.filter(t => t.workload === workload);
        const ids = projects.map(t => t.id);
        const experiments = all.filter(t => t.agent === agent && ids.includes(t.id));
        const broad = new Set(projects.filter(t => ['green', 'mixed'].includes(t.report)).map(t => t.id));
        const pooled = pair(experiments, rates);
        const large = pair(experiments.filter(t => broad.has(t.id)), rates);
        const other = pair(experiments.filter(t => !broad.has(t.id)), rates);
        for (const arm of ['baseline', 'optimized']) {
          const total = pooled[arm], row = group[arm];
          if (total.tasks !== row.attempts || total.first !== row.first || total.calls !== row.calls ||
              Math.abs(total.spend - row.variableCost) > 1e-10 ||
              total.unknown !== row.unknownCalls || total.tokens !== row.input + row.cacheRead + row.cacheWrite + row.output ||
              total.working && total.working !== total.first + total.missedBefore + total.missedAfterOnly) {
            throw new Error('Unreconciled study totals.');
          }
        }
        // Exclude both repeats and both arms for each project. Do not
        // estimate what a different task order would have done to the cache.
        const leaveOut = ids.map(id => pair(experiments.filter(t => t.id !== id), rates).savings);
        output.push({ price, agent, workload, pooled, large, other, leaveOut });
      }
    }
  }
  return output;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = await protocol();
  const rows = breakdown(study, JSON.parse(await source('evidence.json')));
  console.log(JSON.stringify(rows, null, 2));
}
