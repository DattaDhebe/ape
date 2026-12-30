import { pathToFileURL } from 'node:url';
import { readText } from '../../run.mjs';
import { artifacts } from './report.mjs';
import { summarize } from './score.mjs';

const clients = { codex: 'Codex', claude: 'Claude Code' };

// firstSave is the one-based call that caused the change. A missing save
// leaves the entire attempt in scope. Only explicit check actions count.
function measure(rows, { baseline, matched }, { rates, fullCacheRead }) {
  if (matched !== rows.length || baseline.statuses.unmetered) {
    throw Error('Expected matched openings and complete baseline charges.');
  }
  const later = [], tasks = new Set();
  let checks = 0, second = 0, consecutive = 0, noSave = 0, failed = 0;
  for (const row of rows) {
    const before = row.firstSave ? row.calls.slice(0, row.firstSave - 1) : row.calls;
    const positions = before.flatMap((call, i) => call.action === 'check' ? [i] : []);
    checks += positions.length;
    if (positions.length < 2) continue;
    second++;
    tasks.add(row.id);
    if (!row.firstSave) noSave++;
    if (!(row.status === 'complete' && row.verified && row.working)) failed++;
    if (positions.some((i, n) => n > 0 && positions[n - 1] === i - 1)) consecutive++;
    // The second request has already incurred its charge. Count the rest
    // of this session once, including later edits, checks and the reply.
    later.push(...row.calls.slice(positions[1] + 1));
  }
  function price(rate, total) {
    const after = later.reduce((sum, c) => sum + c.extraCost +
      (c.input * rates.input + c.cacheRead * rate + c.cacheWrite * rates.cacheWrite + c.output * rates.output) / 1e6, 0);
    return { after, total, share: total ? after / total : null };
  }
  return {
    attempts: baseline.attempts, matched, failures: baseline.attempts - baseline.successes,
    checks, second, distinct: tasks.size, consecutive, noSave, failed,
    laterCalls: later.length, totalCalls: baseline.calls,
    discount: price(rates.cacheRead, baseline.cost), full: price(fullCacheRead, baseline.fullCost),
  };
}

export async function repeatChecks(evidence) {
  // Validate the public schema, frozen plan, schedule and call counters
  // before inspecting baseline rows. Never pool the experimental arm.
  await artifacts(evidence);
  const summary = summarize(evidence.rows);
  return Object.fromEntries(Object.keys(clients).map(agent => {
    const rows = evidence.rows.filter(r => r.agent === agent && r.arm === 'baseline');
    return [agent, measure(rows, summary[agent].pooled, summary)];
  }));
}

export function markdown(report) {
  const lines = [
    '# How often was a second check requested before any save?',
    '',
    '[Method](README.md) · [Per-call evidence](evidence.json) · [All trial outcomes](results.md)',
    '',
    'Both rounds of the original setup are included, with all failed attempts. Each session counts once. A second check can follow other calls. Consecutive means at least two adjacent check actions before the first confirmed save. Sessions without a save remain eligible throughout.',
    '',
    '| Client | Matched attempts | Failed attempts | Check calls before save | Sessions with 2+ | Distinct tasks with 2+ | Sessions with adjacent checks | No save among 2+ | Failures among 2+ |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|',
  ];
  for (const [agent, label] of Object.entries(clients)) {
    const v = report[agent];
    lines.push('| ' + [label, v.matched + '/' + v.attempts, v.failures, v.checks, v.second, v.distinct,
      v.consecutive, v.noSave, v.failed].join(' | ') + ' |');
  }
  lines.push('', '## Estimated spend after the second check', '',
    'The numerator starts at the next model call and includes all later work in those sessions. The denominator covers every original attempt. Prices use the frozen token rates with reads at 10% or 100% of the fresh input price.',
    '',
    '| Client | Read price | Later calls / all calls | Later USD | Total USD | Share |',
    '|---|---:|---:|---:|---:|---:|');
  for (const [agent, label] of Object.entries(clients)) {
    const v = report[agent];
    for (const [rate, p] of [['10%', v.discount], ['100%', v.full]]) {
      lines.push('| ' + [label, rate, v.laterCalls + '/' + v.totalCalls, '$' + p.after.toFixed(7),
        '$' + p.total.toFixed(7), p.share === null ? 'undefined' : (p.share * 100).toFixed(2) + '%'].join(' | ') + ' |');
    }
  }
  lines.push('', 'A check action records a model request. The ledger contains no arguments or individual check results, so it cannot prove that the same test ran or failed twice. Later calls can be necessary to finish a repair. These shares do not establish avoidable cost or savings.', '',
    'Reproduce from the repository root with `node eval/agent/first-save/repeat-checks.mjs`.', '');
  return lines.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 2) throw Error('Usage: node eval/agent/first-save/repeat-checks.mjs');
  const evidence = JSON.parse(await readText(new URL('evidence.json', import.meta.url)));
  process.stdout.write(markdown(await repeatChecks(evidence)));
}
