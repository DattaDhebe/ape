import { pathToFileURL } from 'node:url';
import { protocol, source } from './run.mjs';
import { verify } from './report.mjs';

// Diagnostics only. No row here changes a planned comparison or recommends
// stopping a real session. A token count cannot establish a stop reason.
export function ceilings(blocks, limit) {
  if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('Missing output limit.');
  const stats = { attempts: 0, incomplete: 0, hit: 0, hitPass: 0, streak: 0, streakPass: 0,
    laterCalls: 0, laterOutput: 0 };
  for (const { trials } of blocks) for (const t of trials) {
    stats.attempts++;
    if (t.status === 'unmetered') stats.incomplete++;
    let previous = false, hit = false, streak = false;
    for (const { output } of t.calls) {
      if (!Number.isSafeInteger(output) || output < 1 || output > limit) throw new Error('Out-of-range output.');
      if (streak) {
        stats.laterCalls++;
        stats.laterOutput += output;
      }
      const full = output === limit;
      if (full && previous && !streak) {
        stats.streak++;
        if (t.pass) stats.streakPass++;
        streak = true;
      }
      if (full && !hit) {
        stats.hit++;
        if (t.pass) stats.hitPass++;
        hit = true;
      }
      previous = full;
    }
  }
  return stats;
}

// Omit each entire project, in turn, across both arms and all repeats.
// Keep the same prices, workload definition and accounting as the primary
// comparison. No model calls are replayed or repriced across cache histories.
export function omissions(study, data) {
  verify(study, data);
  const repairs = study.items.filter(t => t.workload === 'code');
  if (repairs.length < 2) throw new Error('Expected multiple repair projects.');
  const summary = {};
  for (const { id } of repairs) {
    const filter = row => row.id !== id;
    const blocks = study.blocks.map(b => ({ ...b, schedule: b.schedule.filter(filter) }));
    const subset = { ...study, blocks, items: study.items.filter(filter) };
    const reduced = data.blocks.map(b => ({ ...b, trials: b.trials.filter(filter) }));
    const { results } = verify(subset, { ...data, blocks: reduced });
    for (const [price, band] of Object.entries(results)) {
      summary[price] ??= {};
      for (const [agent, { code }] of Object.entries(band)) {
        const select = ({ first, attempts, costPerSuccess }) => ({ first, attempts, costPerSuccess });
        const rows = summary[price][agent] ??= [];
        rows.push({ omitted: id, baseline: select(code.baseline), optimized: select(code.optimized),
          savings: code.savings });
      }
    }
  }
  return summary;
}

async function history() {
  for (const name of ['checked', 'guided', 'linked', 'steady', 'native', 'map']) {
    const { published } = await import('../' + name + '/evidence.mjs');
    await published();
    const { output } = JSON.parse(await source('../' + name + '/plan.json'));
    const { blocks } = JSON.parse(await source('../' + name + '/evidence.json'));
    console.log(name, output, JSON.stringify(ceilings(blocks, output)));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await history();
  const data = JSON.parse(await source('evidence.json'));
  const study = await protocol();
  const comparison = omissions(study, data);
  console.log('precheck', study.plan.output, JSON.stringify(ceilings(data.blocks, study.plan.output)));
  for (const [price, clients] of Object.entries(comparison)) for (const [agent, rows] of Object.entries(clients)) {
    for (const { omitted, baseline, optimized, savings } of rows) {
      console.log(price, agent, 'omitting', omitted, 'passes', baseline.first, optimized.first, 'of', baseline.attempts,
        'savings', savings === null ? 'undefined' : (100 * savings).toFixed(1) + '%');
    }
  }
}
