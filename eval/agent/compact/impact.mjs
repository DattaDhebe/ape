import { pathToFileURL } from 'node:url';
import { protocol, source } from './run.mjs';
import { verify } from './report.mjs';

// Pair by identity, including repeat. Use the trial arm's observed selection
// for both sides. A missing first call cannot establish a fallback.
export function groupOf(task, workload) {
  if (!task.calls.length) return 'unknown';
  return !task.topic ? 'unchanged' : task.topic === workload ? 'matched' : 'wrong';
}

function total(rows, rates) {
  const counts = {
    attempts: rows.length, first: 0, missing: 0, calls: 0, firstTokens: 0, cachedFirst: 0,
    firstInput: 0, laterInput: 0, output: 0, extra: 0,
  };
  for (const t of rows) {
    if (t.pass) counts.first++;
    if (t.status === 'unmetered') counts.missing++;
    for (const [i, c] of t.calls.entries()) {
      counts.calls++;
      if (!i) {
        counts.firstTokens += c.input + c.cacheRead + c.cacheWrite;
        counts.cachedFirst += c.cacheRead;
      }
      counts[i ? 'laterInput' : 'firstInput'] +=
        (c.input * rates.input + c.cacheRead * rates.cacheRead + c.cacheWrite * rates.cacheWrite) / 1e6;
      counts.output += c.output * rates.output / 1e6;
      counts.extra += c.extraCost;
    }
  }
  counts.known = counts.firstInput + counts.laterInput + counts.output + counts.extra;
  return counts;
}

// Descriptive only. These groups have different task mixes and must never
// replace the predeclared comparison with every attempted session included.
export function breakdown(study, data) {
  const { results } = verify(study, data);
  const parts = [];
  for (const [agent, groups] of Object.entries(results.observed)) {
    const byArm = arm => new Map(data.blocks.filter(b => b.agent === agent && b.arm === arm)
      .flatMap(b => b.trials.map(t => [b.repeat + '/' + t.id, t])));
    const baseline = byArm('baseline');
    const optimized = byArm('optimized');
    const workloads = new Map(study.items.map(t => [t.id, t.workload]));
    for (const [workload, { rates }] of Object.entries(groups)) {
      const pairs = [...optimized].filter(([, t]) => workloads.get(t.id) === workload);
      for (const role of ['matched', 'unchanged', 'wrong', 'unknown']) {
        const subset = pairs.filter(([, t]) => groupOf(t, workload) === role);
        if (!subset.length) continue;
        parts.push({
          agent, workload, role,
          baseline: total(subset.map(([id]) => baseline.get(id)), rates),
          optimized: total(subset.map(([, t]) => t), rates),
        });
      }
    }
  }
  return parts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const parts = breakdown(await protocol(), JSON.parse(await source('evidence.json')));
  console.log('Estimated USD at discounted cache rates. Each amount covers every known call in that group.');
  console.log('Unknown calls are counted separately. Setup and extra charges are zero.');
  for (const { agent, workload, role, baseline, optimized } of parts) {
    console.log(agent, workload, role, baseline.attempts, 'pairs');
    for (const [name, r] of [['Standard', baseline], ['Compact', optimized]]) {
      console.log(' ', name, 'passes', r.first, 'calls', r.calls, 'unknown', r.missing,
        'initial tokens', r.firstTokens, 'cached', r.cachedFirst, 'first input', r.firstInput.toFixed(7),
        'later input', r.laterInput.toFixed(7), 'output', r.output.toFixed(7), 'known', r.known.toFixed(7));
    }
  }
}
