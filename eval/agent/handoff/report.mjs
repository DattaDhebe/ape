import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { categories } from '../checked/diagnose.mjs';
import { protocol, source, readLedger } from './run.mjs';

const check = (value, message) => { if (!value) throw new Error(message); };
const list = (rows, n) => Array.isArray(rows) && rows.length === n &&
  same(Object.keys(rows), Array.from({ length: n }, (_, i) => String(i)));
const fields = (row, names) => check(row && typeof row === 'object' && !Array.isArray(row) &&
  same(Object.keys(row).sort(), names.split(' ').sort()), 'Unexpected evidence fields.');
const natural = n => Number.isSafeInteger(n) && n >= 0;

function auditTrial({ plan }, arm, trial, id) {
  fields(trial, 'id attempts');
  const { attempts } = trial;
  check(trial.id === id && (list(attempts, 1) || list(attempts, 2)), 'Bad trial ID or attempts.');
  for (const [i, row] of attempts.entries()) {
    fields(row, 'status calls toolCalls accepted changed duplicate problem pass');
    const { calls, status, toolCalls, problem, accepted, changed, duplicate, pass } = row;
    const unknown = status === 'unmetered';
    check(['complete', 'limit', 'exit', 'unmetered'].includes(status) &&
      (unknown ? categories.includes(problem) : problem === null), 'Bad session status.');
    check([accepted, changed, duplicate, pass].every(b => typeof b === 'boolean') &&
      (!accepted || status === 'complete') && (!pass || accepted) &&
      (!changed || (accepted && arm === 'optimized')) &&
      (!duplicate || (i === 1 && status === 'complete' && !accepted)), 'Inconsistent outcome.');
    check((unknown ? toolCalls === null : natural(toolCalls)) && Array.isArray(calls) &&
      (unknown ? calls.length < plan.limit : calls.length > 0 && calls.length <= plan.limit) &&
      list(calls, calls.length), 'Incomplete call inventory.');
    for (const call of calls) {
      fields(call, 'input output cacheRead cacheWrite extraCost');
      const { input, output, cacheRead, cacheWrite, extraCost } = call;
      check(Object.values(call).every(natural) && extraCost === 0 && input + cacheRead + cacheWrite > 0 &&
        output > 0 && output <= plan.output && input + cacheRead + cacheWrite + output < plan.context,
      'Invalid metering.');
    }
  }
  check((attempts.length === 2) === (!attempts[0].accepted && attempts[0].status === 'complete'),
    'Wrong retry decision.');
}

export function verify(study, evidence) {
  fields(evidence, 'planSha256 blocks');
  check(evidence.planSha256 === study.planSha256 && list(evidence.blocks, study.blocks.length), 'Unmatched study.');
  for (const [i, b] of evidence.blocks.entries()) {
    fields(b, 'agent arm repeat trials');
    const { ids, ...meta } = study.blocks[i];
    const { trials, ...actual } = b;
    check(same(actual, meta) && list(trials, ids.length), 'Incomplete block or changed order.');
    trials.forEach((trial, j) => auditTrial(study, b.arm, trial, ids[j]));
    const first = trials[0].attempts[0].calls[0];
    check(!first || first.cacheRead === 0, 'Expected a cold start.');
  }
  return evidence;
}

const count = (rows, fn) => rows.filter(fn).length;
const sum = (rows, fn) => rows.reduce((total, r) => total + fn(r), 0);
const final = t => t.attempts.at(-1).pass;
function armStats(trials, rates) {
  const tries = trials.flatMap(t => t.attempts);
  const calls = tries.flatMap(a => a.calls);
  const first = count(trials, t => t.attempts[0].pass);
  const success = count(trials, final);
  const unknown = count(tries, a => a.status === 'unmetered');
  // Integer hundredths of a microdollar. These pinned rates are exact
  // at this precision. No floating point accumulation at decision cutoffs.
  const units = rows => sum(rows, c => c.extraCost * 1e8 + sum(Object.keys(rates), k => c[k] * Math.round(rates[k] * 100)));
  const knownUnits = units(calls);
  const known = knownUnits / 1e8;
  return {
    tasks: trials.length, attempts: tries.length, first, success, retries: tries.length - trials.length,
    duplicates: count(tries, a => a.duplicate), unknown, calls: calls.length + unknown,
    incomplete: count(tries, a => a.status !== 'complete'), tools: unknown ? null : sum(tries, a => a.toolCalls),
    changed: count(tries, a => a.changed), changedWrong: count(tries, a => a.changed && !a.pass),
    acceptedWrong: count(tries, a => a.accepted && !a.pass),
    tokens: Object.fromEntries(Object.keys(rates).map(k => [k, sum(calls, c => c[k])])),
    knownUnits, known, retrySpend: units(trials.flatMap(t => t.attempts[1]?.calls ?? [])) / 1e8,
    cost: !unknown && success ? known / success : null,
  };
}

function pair(data, plan, agent, workload, repeat, full) {
  const group = arm => data.blocks.filter(b => b.agent === agent && b.arm === arm && (!repeat || b.repeat === repeat))
    .flatMap(b => b.trials.filter(t => t.id.startsWith(workload + '-')));
  const a = group('baseline'), b = group('optimized');
  const rates = full ? { ...plan.rates, cacheRead: plan.rates.input, cacheWrite: plan.rates.input } : plan.rates;
  const baseline = armStats(a, rates), optimized = armStats(b, rates);
  const denominator = baseline.knownUnits * optimized.success;
  const saved = denominator - optimized.knownUnits * baseline.success;
  check(Number.isSafeInteger(denominator) && Number.isSafeInteger(saved), 'Oversized comparison.');
  const savings = baseline.cost && optimized.cost ? saved / denominator : null;
  const reasons = [];
  if (savings === null) reasons.push('undefined');
  else if (savings < 0.30) reasons.push('cost');
  if (optimized.first < baseline.first) reasons.push('first');
  if (optimized.success < baseline.success) reasons.push('eventual');
  if (!optimized.changed) reasons.push('inactive');
  return {
    baseline, optimized, savings, reasons,
    gained: count(a, (t, i) => !final(t) && final(b[i])),
    lost: count(a, (t, i) => final(t) && !final(b[i])),
    firstLost: count(a, (t, i) => t.attempts[0].pass && !b[i].attempts[0].pass),
  };
}

export function report(study, data) {
  verify(study, data);
  const { plan } = study;
  const result = [];
  for (const agent of Object.keys(plan.agents)) {
    for (const workload of plan.workloads) {
      const views = [false, true].map(full => {
        const rounds = [1, 2, 3].map(n => pair(data, plan, agent, workload, n, full));
        return { ...pair(data, plan, agent, workload, null, full), rounds };
      });
      const all = views.flatMap(v => [v, ...v.rounds]);
      const meets = all.every(v => v.reasons.length === 0);
      result.push({ agent, workload, discounted: views[0], full: views[1], meets,
        stretch: meets && all.every(v => v.savings >= 0.5), inconclusive: all.some(v => v.savings === null) });
    }
  }
  return result;
}

export const published = async () => report(await protocol(), JSON.parse(await source('evidence.json')));

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv[2] === 'score') {
    const study = await protocol();
    const safe = verify(study, await readLedger(study));
    const rows = safe.blocks.map(({ trials, ...meta }) => '    ' + JSON.stringify(meta).slice(0, -1) +
      ',"trials":[\n      ' + trials.map(t => JSON.stringify(t)).join(',\n      ') + '\n    ]}');
    const raw = '{\n  "planSha256": "' + safe.planSha256 + '",\n  "blocks": [\n' + rows.join(',\n') + '\n  ]\n}\n';
    check(same(JSON.parse(raw), safe), 'Export mismatch.');
    await writeFile(new URL('evidence.json', import.meta.url), raw, { flag: 'wx' });
  } else if (process.argv[2] !== 'verify') throw new Error('Choose score or verify.');
  console.log(JSON.stringify(await published(), null, 2));
}
