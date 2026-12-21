// Exploratory only. Keep every original attempt, grade and price. Each
// bucket counts whole sessions, never the marginal cost of an extra check.
import { pathToFileURL } from 'node:url';
import { protocol, source } from './run.mjs';
import { verify } from './report.mjs';

export function history(trial) {
  if (trial.status === 'unmetered') return { bucket: 'missing', laterPass: false };
  let consecutive = 0, longest = 0, lastRecovery = 0;
  for (const action of trial.tools) {
    if (action.tool !== 'write_file' || !action.ok) continue;
    if (action.checked === 'fail') {
      consecutive++;
      longest = Math.max(longest, consecutive);
    } else {
      if (action.checked === 'pass') lastRecovery = longest;
      consecutive = 0;
    }
  }
  return {
    bucket: longest >= 2 ? 'repeated' : longest ? 'isolated' : 'none',
    laterPass: longest > 0 && lastRecovery >= Math.min(longest, 2),
  };
}

export function summarize(data, rates) {
  const rows = [];
  for (const agent of ['codex', 'claude']) {
    const repairs = data.blocks.filter(b => b.agent === agent && b.arm === 'optimized')
      .flatMap(b => b.trials).filter(t => t.id.startsWith('onsave-code-'))
      .map(t => ({ ...t, ...history(t) }));
    for (const bucket of ['none', 'isolated', 'repeated', 'missing']) {
      const group = repairs.filter(t => t.bucket === bucket);
      if (!group.length) continue;
      const calls = group.flatMap(t => t.calls);
      const cost = calls.reduce((n, c) => n + c.extraCost +
        Object.entries(rates).reduce((sum, [key, rate]) => sum + c[key] * rate, 0) / 1e6, 0);
      const count = f => group.filter(f).length;
      rows.push({
        agent, bucket, sessions: group.length, laterPass: count(t => t.laterPass),
        completed: count(t => t.pass), limited: count(t => t.status === 'limit'),
        calls: calls.length, knownCost: cost,
      });
    }
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = await protocol();
  const data = JSON.parse(await source('evidence.json'));
  verify(study, data);
  console.table(summarize(data, study.plan.rates));
}
