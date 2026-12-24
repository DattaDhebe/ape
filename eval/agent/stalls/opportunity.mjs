import { pathToFileURL } from 'node:url';
import { readText } from '../../run.mjs';
import { protocol } from './screen.mjs';

const sum = values => values.reduce((a, b) => a + b, 0);

// A deliberately generous bound. Include *any* three failed tools, regardless
// of diagnostic, command, intervening progress, or whether a retry happened.
// Freeze every other call and give the intervention free, perfect follow-up.
export function ceiling(trials, threshold, full) {
  if (![1, 3].includes(threshold) || !trials.length) throw new Error('Invalid threshold or missing trials.');
  const cost = c => {
    if (c.extraCost !== 0 || [c.input, c.output, c.cacheRead, c.cacheWrite].some(n => !Number.isSafeInteger(n) || n < 0)) {
      throw new Error('Invalid charges.');
    }
    return c.input * 10 + c.output * 40 + c.cacheRead * (full ? 10 : 1) + c.cacheWrite * (full ? 10 : 12.5);
  };
  let spent = 0, after = 0, successes = 0, exposed = 0, failed = 0, unknown = 0, calls = 0;
  for (const t of trials) {
    calls += t.calls.length;
    spent += sum(t.calls.map(cost));
    if (t.status === 'unmetered') { unknown++; continue; }
    if (t.pass) successes++;
    const failedTools = t.tools.filter(a => a.ok === false);
    const at = failedTools[threshold - 1]?.at;
    if (failedTools.length < threshold) continue;
    if (!Number.isInteger(at) || at < 1 || at > t.calls.length) throw new Error('Invalid tool timing.');
    // A terminal result cannot change the already submitted final answer.
    if (at === t.calls.length) continue;
    exposed++;
    if (!t.pass) failed++;
    after += sum(t.calls.slice(at).map(cost));
  }
  const defined = spent > 0 && successes && !unknown;
  return { attempts: trials.length, calls, unknown, successes, exposed, failed,
    spend: spent / 1e7, laterSpend: after / 1e7,
    share: spent && !unknown ? after / spent : null,
    ceiling: defined ? 1 - (spent - after) * successes / (spent * (successes + failed)) : null };
}

export async function opportunity() {
  const plan = await protocol();
  const rows = [];
  for (const name of plan.studies) {
    const dir = new URL('../' + name + '/', import.meta.url);
    const { published } = await import(new URL('evidence.mjs', dir));
    await published();
    const { blocks } = JSON.parse(await readText(new URL('evidence.json', dir)));
    for (const agent of ['codex', 'claude']) {
      const pairs = blocks.filter(b => b.agent === agent && b.arm === 'baseline');
      if (pairs.length !== 2 || pairs[0].repeat !== 1 || pairs[1].repeat !== 2) throw new Error('Unmatched blocks.');
      for (const workload of ['code', 'extraction', 'classification', 'writing']) {
        for (const repeat of [0, 1, 2]) {
          const tasks = pairs.filter(b => !repeat || b.repeat === repeat).flatMap(b =>
            b.trials.filter(t => t.id.startsWith('suite-' + workload + '-')));
          if (tasks.length !== (workload === 'code' ? 6 : 4) * (repeat ? 1 : 2)) throw new Error('Incomplete sample.');
          for (const threshold of [1, 3]) {
            const observed = ceiling(tasks, threshold, false);
            const full = ceiling(tasks, threshold, true);
            rows.push({ name, agent, workload, repeat, threshold, ...observed, fullCeiling: full.ceiling,
              fullShare: full.share });
          }
        }
      }
    }
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = await opportunity();
  if (process.argv.includes('--details')) console.log(JSON.stringify(rows, null, 2));
  else for (const agent of ['codex', 'claude']) {
    for (const workload of ['code', 'extraction', 'classification', 'writing']) {
      for (const threshold of [1, 3]) {
        const set = rows.filter(r => r.agent === agent && r.workload === workload && r.threshold === threshold);
        const pooled = set.filter(r => r.repeat === 0);
        const total = key => sum(pooled.map(r => r[key]));
        const possible = pooled.filter(p => set.filter(r => r.name === p.name)
          .every(r => r.ceiling >= 0.3 && r.fullCeiling >= 0.3));
        console.log(agent, workload, threshold, 'failed tools, pooled within study and across both repeats',
          total('exposed'), 'of', total('attempts'), 'exposed,', total('failed'), 'unsolved,',
          total('unknown'), 'unmetered, possible studies:', possible.map(r => r.name).join(',') || 'none');
      }
    }
  }
}
