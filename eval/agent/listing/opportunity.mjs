// Descriptive audit of earlier public records. No agent in these studies
// received source code as part of a file listing.
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const studies = ['readback', 'recovery', 'example'];

// Count proposals by model call, not the order in which a host executed
// parallel tools. A test attached to a read is part of the same result.
export function opening(tools) {
  const first = tools.filter(t => t.at === 1);
  const listed = first.length === 1 && first[0].tool === 'list_files' && first[0].ok === true;
  const next = tools.filter(t => t.at === 2 && !(t.tool === 'check' && t.via === 'read'));
  const followed = listed && next.length === 1 && next[0].tool === 'read_file' &&
    next[0].ok === true && next[0].target === true;
  return { listed, followed };
}

const sum = (calls, field) => calls.reduce((n, c) => n + c[field], 0);
const usage = calls => Object.fromEntries(['input', 'cacheRead', 'cacheWrite', 'output', 'extraCost']
  .map(k => [k, sum(calls, k)]));

function summarize(rows, rates) {
  const repairs = rows.filter(t => t.repair);
  const controls = rows.filter(t => !t.repair);
  const interrupted = repairs.filter(t => t.status === 'unmetered');
  const histories = repairs.filter(t => t.status !== 'unmetered');
  const listed = histories.filter(t => t.listed);
  const pairs = listed.filter(t => t.followed);
  const reads = usage(pairs.map(t => t.calls[1]));
  const calls = histories.flatMap(t => t.calls);
  const all = usage(calls);
  const partial = interrupted.flatMap(t => t.calls);
  const retained = usage(partial);
  const staticUsage = usage(controls.flatMap(t => t.calls));
  function price(rate) {
    const cost = u => u.extraCost + Object.entries(rate).reduce((n, [k, v]) => n + v * u[k], 0) / 1e6;
    const readSpend = cost(reads), repairSpend = cost(all), controlSpend = cost(staticUsage);
    return {
      readSpend, repairSpend, controlSpend, retainedSpend: cost(retained),
      share: repairSpend ? readSpend / repairSpend : null,
      mixShare: repairSpend + controlSpend ? readSpend / (repairSpend + controlSpend) : null,
    };
  }
  return {
    attempts: repairs.length, interrupted: interrupted.length, retainedCalls: partial.length,
    histories: histories.length, calls: calls.length, listed: listed.length, pairs: pairs.length,
    otherStarts: histories.length - listed.length, withoutRead: listed.length - pairs.length,
    named: pairs.filter(t => t.named).length, passed: pairs.filter(t => t.pass).length,
    controls: controls.length, controlsListed: controls.filter(t => t.listed).length,
    reads, discounted: price(rates.discounted), full: price(rates.full),
  };
}

export async function published() {
  const entries = [];
  let rates;
  for (const study of studies) {
    const { protocol, source } = await import('../' + study + '/run.mjs');
    const { verify } = await import('../' + study + '/report.mjs');
    const plan = await protocol();
    const data = JSON.parse(await source('evidence.json'));
    const { results } = verify(plan, data);
    const current = { discounted: results.observed.codex.code.rates, full: results.cold.codex.code.rates };
    rates ??= current;
    if (!isDeepStrictEqual(current, rates)) throw new Error('Study rates differ.');
    const items = new Map(plan.items.map(item => [item.id, item]));
    for (const { agent, arm, trials } of data.blocks) {
      const setup = arm === 'baseline' ? 'baseline' : 'installed';
      for (const { id, status, pass, calls, tools } of trials) {
        const item = items.get(id);
        const repair = item.workload === 'code';
        const start = status === 'unmetered' ? {} : opening(tools);
        if (!repair && (status === 'unmetered' || start.followed || item.file)) {
          throw new Error('Unexpected read-only control.');
        }
        entries.push({ study, agent, setup, status, pass, calls, repair,
          named: repair && item.request.includes(item.file), ...start });
      }
    }
  }
  // Totals overlap the component rows. The installed group includes both
  // experimental arms in each three-setup study, each counted once.
  const rows = [];
  for (const study of [...studies, 'all']) for (const agent of ['codex', 'claude']) {
    for (const setup of ['baseline', 'installed', 'all']) {
      const group = entries.filter(t => t.agent === agent && (study === 'all' || t.study === study) &&
        (setup === 'all' || t.setup === setup));
      rows.push({ study, agent, setup, ...summarize(group, rates) });
    }
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const percent = n => n === null ? 'undefined' : (100 * n).toFixed(1) + '%';
  console.log('Each pair starts with a successful listing alone and a successful target read alone on call two.');
  console.log('Named counts pairs where the request specified the path. A target read may be a range.');
  console.log('Shares price the entire second call against all repair calls with known histories, including failures.');
  console.log('Read-only controls have no repair target. Mix shares include their spend with no direct opportunity.');
  console.log('Interrupted repairs lack tool histories. Their known calls are separate and each has one unknown charge.');
  console.log('These estimates describe existing usage. Changing a listing may alter later calls and outcomes.');
  console.log('Rows marked all overlap the component rows. Installed groups every setup with the guide.');
  console.table((await published()).map(r => ({
    study: r.study, agent: r.agent, setup: r.setup, histories: r.histories + '/' + r.attempts,
    listed: r.listed, pairs: r.pairs, named: r.named, passed: r.passed, calls: r.calls,
    discounted: percent(r.discounted.share), full: percent(r.full.share), controls: r.controls,
    mixDiscount: percent(r.discounted.mixShare), mixFull: percent(r.full.mixShare),
    interrupted: r.interrupted, retainedCalls: r.retainedCalls,
  })));
}
