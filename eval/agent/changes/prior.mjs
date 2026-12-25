import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const studies = ['two-checks', 'initial', 'grounded', 'recovery', 'listing', 'example', 'readback'];
const saved = a => a.tool === 'write_file' && a.ok;
const ran = a => a.tool === 'check' && Object.hasOwn(a, 'passes');

// Only the first accepted save and the first real check of that version.
// A rejected write leaves the version intact. A later successful write
// cannot retroactively earn the first save a check or an earlier receipt.
export function firstCheck(tools, total) {
  const write = tools.findIndex(saved);
  if (write < 0) return null;
  const later = tools.slice(write + 1);
  const next = later.findIndex(saved);
  const check = later.slice(0, next < 0 ? undefined : next).find(ran);
  if (!check) return { checked: false };
  if (![8, 57].includes(total) || ![total - 2, total - 1, total].includes(check.passes) ||
      check.ok !== (check.passes === total)) throw new Error('Unexpected first check.');
  if (check.ok) return { checked: true, failed: false };
  // The original fixture in every study failed one of two public cases.
  // Equal totals cannot establish which case failed or whether it changed.
  const starting = tools.slice(0, write).filter(ran);
  if (starting.some(a => a.ok || a.passes !== total - 1)) throw new Error('Unexpected starting result.');
  return {
    checked: true, failed: true, at: check.at, automatic: check.via === 'save',
    sameCount: check.passes === total - 1, startingRun: starting.length > 0,
    startingSeen: starting.some(a => a.received && a.receivedAt <= tools[write].at),
    received: check.received,
    // A receipt on turn N can inform a write proposed by turn N itself.
    timely: check.received && (next < 0 || check.receivedAt <= later[next].at),
  };
}

// Descriptive sums of recorded charges only. Keep the known calls preceding
// a missing charge, without assuming anything about the missing tool history.
function summary(trials) {
  const counts = { attempts: trials.length, unmetered: 0, saves: 0, checked: 0,
    failed: 0, automaticFailures: 0, sameCount: 0, lowerCount: 0, startingRun: 0,
    startingSeen: 0, received: 0, timely: 0, passed: 0, executable: 0,
    timelyPassed: 0, timelyExecutable: 0 };
  let known = 0, later = 0, full = 0, laterFull = 0;
  for (const { trial: t, total } of trials) {
    const first = t.status === 'unmetered' ? null : firstCheck(t.tools, total);
    if (t.status === 'unmetered') counts.unmetered++;
    // Units of USD 1/20,000,000. No paid tools or optimizer calls.
    for (const [i, c] of t.calls.entries()) {
      const fresh = 20 * c.input + 80 * c.output;
      const price = fresh + 2 * c.cacheRead + 25 * c.cacheWrite;
      const allFresh = fresh + 20 * (c.cacheRead + c.cacheWrite);
      known += price;
      full += allFresh;
      // The call requesting the failed check is already spent. The remaining
      // charges include calls without a timely receipt and are not savings.
      if (first?.failed && i >= first.at) {
        later += price;
        laterFull += allFresh;
      }
    }
    if (!first) continue;
    counts.saves++;
    if (first.checked) counts.checked++;
    if (!first.failed) continue;
    counts.failed++;
    if (first.automatic) counts.automaticFailures++;
    counts[first.sameCount ? 'sameCount' : 'lowerCount']++;
    for (const field of ['startingRun', 'startingSeen', 'received', 'timely']) {
      if (first[field]) counts[field]++;
    }
    if (t.pass) counts.passed++;
    if (t.executable) counts.executable++;
    if (first.timely && t.pass) counts.timelyPassed++;
    if (first.timely && t.executable) counts.timelyExecutable++;
  }
  return { ...counts, knownUSD: known / 2e7, laterUSD: later / 2e7,
    fullKnownUSD: full / 2e7, fullLaterUSD: laterFull / 2e7 };
}

export async function prior() {
  const rows = [];
  const agents = { codex: [], claude: [] };
  for (const name of studies) {
    const dir = new URL('../' + name + '/', import.meta.url);
    const { protocol, source } = await import(new URL('run.mjs', dir));
    const { verify } = await import(new URL(name === 'two-checks' ? 'account.mjs' : 'report.mjs', dir));
    const study = await protocol();
    const data = JSON.parse(await source('evidence.json'));
    verify(study, data);
    if (!isDeepStrictEqual(study.plan.rates, { input: 1, output: 4, cacheRead: 0.1, cacheWrite: 1.25 })) {
      throw new Error('Unmatched token rates.');
    }
    const sizes = new Map(study.items.filter(t => t.workload === 'code').map(t =>
      [t.id, { focus: 8, green: 57 }[t.report]]));
    for (const { agent, arm, repeat, trials } of data.blocks) {
      const repairs = trials.filter(t => sizes.has(t.id)).map(trial => ({ trial, total: sizes.get(trial.id) }));
      if (repairs.length !== 6 || repairs.some(r => !r.total)) throw new Error('Incomplete repair block.');
      agents[agent].push(...repairs);
      rows.push({ name, agent, arm, repeat, ...summary(repairs) });
    }
  }
  return { codex: summary(agents.codex), claude: summary(agents.claude), rows };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { rows, ...agents } = await prior();
  console.log(JSON.stringify(process.argv.includes('--details') ? rows : agents, null, 2));
}
