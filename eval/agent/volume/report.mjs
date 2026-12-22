import { isDeepStrictEqual as same } from 'node:util';
import { record as grade, verify as validate } from '../precheck/report.mjs';
import { verifyAttempts } from '../desk/account.mjs';

const saved = a => a.tool === 'write_file' && a.ok;
const checked = a => a.tool === 'check' && a.received;
const count = (rows, test) => rows.filter(test).length;
const early = t => /^volume-code-0[135]$/.test(t.id);
const named = t => /^volume-code-0[123]$/.test(t.id);
const known = t => t.status !== 'unmetered';
const before = t => {
  const first = t.tools.findIndex(saved);
  return first > 0 && t.tools.slice(0, first).some(a => checked(a) && !a.ok);
};
const after = t => {
  const last = t.tools.findLastIndex(saved);
  return last >= 0 && t.tools.slice(last + 1).some(a => checked(a) && a.ok);
};

export function verifiedFix(t) {
  return t.executable && after(t) && (!early(t) || before(t));
}

function action(a, item, calls, b) {
  if (!Number.isSafeInteger(a.bytes) || a.bytes < 0) throw new Error('Invalid tool size.');
  const { received, passes, clipped, ...basic } = a;
  if (a.tool !== 'check' || passes === undefined) {
    if (!same(a, basic) || a.tool === 'check' && a.ok) throw new Error('Unexpected report fields.');
    return basic;
  }
  const total = item.report === 'focus' || !item.report ? 6 : 144;
  if (typeof clipped !== 'boolean' || clipped && (!received || b.arm !== 'baseline' || total !== 144 ||
      (b.agent === 'claude' ? a.ok || a.bytes <= 10000 : a.bytes <= 11964)) ||
      typeof received !== 'boolean' || received && calls < 2 || typeof a.ok !== 'boolean' ||
      !Number.isSafeInteger(a.bytes) || a.bytes <= 0 || !Number.isSafeInteger(passes) ||
      (item.file ? a.ok ? passes !== total + 2 : ![total, total + 1].includes(passes) :
        passes !== total || a.ok !== (item.report !== 'mixed'))) throw new Error('Invalid test results.');
  // In the existing document grader a verified read is the source of
  // truth. Here that source is a received test result, even on failure.
  return item.file ? basic : { ...basic, tool: 'read_file', ok: received };
}

function project(study, blocks, scored) {
  const tasks = new Map(study.items.map(t => [t.id, t]));
  return blocks.map(b => ({ ...b, trials: b.trials.map(t => {
    if (Object.hasOwn(t, 'shownAt') || Object.hasOwn(t, 'consulted')) throw new Error('Unexpected source.');
    if (!known(t)) return { ...t, shownAt: null };
    const item = tasks.get(t.id);
    if (!item || !Array.isArray(t.tools)) throw new Error('Invalid item.');
    const tools = t.tools.map(a => {
      const result = action(a, item, t.calls.length, b);
      if (!item.file && ['search', 'read_file'].includes(a.tool)) return { ...result, bytes: 0 };
      return result;
    });
    const copy = { ...t, tools, shownAt: null, consulted: !!item.report && !item.file && t.tools.some(checked) };
    if (scored && item.file) {
      if (typeof t.executable !== 'boolean' || t.executable && (t.empty || t.publicPassed !== true) ||
          t.grade !== verifiedFix(t)) throw new Error('Invalid repair grade.');
      delete copy.executable;
    }
    return copy;
  }) }));
}

export async function record(study, runs, panel) {
  const data = await grade(study, project(study, runs, false), panel);
  for (const [i, b] of data.blocks.entries()) {
    for (const [j, t] of b.trials.entries()) {
      delete t.shownAt;
      if (!known(t)) continue;
      delete t.consulted;
      t.tools = structuredClone(runs[i].trials[j].tools);
      if (t.id.startsWith('volume-code-')) {
        t.executable = t.grade;
        t.grade = verifiedFix(t);
        if (!t.grade) t.pass = false;
      }
    }
  }
  verify(study, data);
  return data;
}

function activity(rows) {
  const completed = rows.filter(known);
  const actions = completed.flatMap(t => t.tools);
  const reports = actions.filter(checked);
  const sum = (list, prop) => list.reduce((n, a) => n + a[prop], 0);
  const bytes = sum(actions, 'bytes');
  if (!Number.isSafeInteger(bytes)) throw new Error('Invalid tool sizes.');
  return {
    sessions: count(completed, t => t.tools.some(checked)), checks: count(actions, a => a.tool === 'check'),
    delivered: reports.length, clipped: count(reports, t => t.clipped), failed: count(reports, a => !a.ok), lines: sum(reports, 'passes'),
    eligibleLines: reports.reduce((sum, t) => sum + Math.max(0, t.passes - 12), 0),
    bytes, reportBytes: sum(reports, 'bytes'), executable: count(completed, t => t.executable),
    before: count(completed.filter(early), before), after: count(completed, after),
  };
}

export function verify(study, data) {
  const clean = project(study, data.blocks, true);
  validate(study, { ...data, blocks: clean });
  const blocks = clean.map(b => ({ ...b, trials: b.trials.map(({ shownAt, consulted, publicPassed, problem, ...t }) => t) }));
  const { results, qualifies } = verifyAttempts(study, { ...data, blocks });
  const tasks = new Map(study.items.map(t => [t.id, t]));
  for (const band of Object.values(results)) {
    for (const [agent, groups] of Object.entries(band)) {
      for (const [name, g] of Object.entries(groups)) {
        const code = name === 'code';
        const subsets = code ? { beforeAndAfter: early, afterOnly: t => !early(t), named, unnamed: t => !named(t),
          focus: t => tasks.get(t.id).report === 'focus', green: t => tasks.get(t.id).report === 'green' } :
          { selfContained: t => tasks.get(t.id).inline, ...Object.fromEntries(['focus', 'mixed', 'green']
            .map(kind => [kind, t => tasks.get(t.id).report === kind])) };
        const trials = data.blocks.filter(b => b.agent === agent).flatMap(b => b.trials
          .filter(t => tasks.get(t.id).workload === name).map(t => ({ ...t, arm: b.arm, repeat: b.repeat })));
        for (const row of [g, ...g.byRepeat]) {
          for (const arm of ['baseline', 'optimized']) {
            const rows = trials.filter(t => t.arm === arm && (row === g || row.repeat === t.repeat));
            const s = row[arm];
            const detail = activity(rows);
            detail.requested = count(rows.filter(known), t => !tasks.get(t.id).inline && t.tools.some(checked));
            // Publish a small scorecard with actual counts only. Do not
            // surface the virtual file events used to verify report credit.
            const fields = ['attempts', 'first', 'success', 'firstAccuracy', 'eventualAccuracy',
              'input', 'cacheRead', 'cacheWrite', 'output', 'extraCost', 'variableCost', 'setup',
              'costPerSuccess', 'calls', 'statuses', 'unknownCalls'];
            const split = Object.fromEntries(Object.entries(subsets).map(([key, select]) => {
              const slice = rows.filter(select);
              return [key, { attempts: slice.length, first: count(slice, t => t.pass) }];
            }));
            const omitted = arm === 'optimized' ? detail.eligibleLines : 0;
            row[arm] = { ...Object.fromEntries(fields.map(k => [k, s[k]])), ...detail, omitted, split };
          }
          const a = row.baseline, b = row.optimized;
          const selected = trials.filter(t => row === g || t.repeat === row.repeat);
          const matches = selected.filter(t => t.arm === 'optimized');
          const losses = selected.filter(t => t.arm === 'baseline' && t.pass &&
            !matches.some(m => m.id === t.id && m.repeat === t.repeat && m.pass));
          row.lost = losses.length;
          row.gained = b.first - a.first + row.lost;
          if (row.lost) row.reasons.push('Lost at least one matched first pass.');
          if (!a.requested || !b.requested || !a.eligibleLines || !b.eligibleLines) {
            row.inconclusive = true;
            row.reasons.push('Missing metered large test report in a setup.');
          }
          for (const key of Object.keys(subsets)) {
            if (b.split[key].first < a.split[key].first) row.reasons.push('Fewer first passes for ' + key + '.');
          }
          if (b.executable < a.executable) row.reasons.push('Fewer working repairs.');
          row.meetsTarget &&= !row.inconclusive && !row.reasons.length && row.savings >= 0.3 && b.first >= a.first;
        }
        if (g.byRepeat.some(r => r.inconclusive || r.meetsTarget !== g.meetsTarget)) g.inconclusive = true;
        if (g.inconclusive || g.byRepeat.some(r => !r.meetsTarget)) g.meetsTarget = false;
      }
    }
  }
  for (const agent of Object.keys(qualifies)) {
    qualifies[agent] = Object.values(results).every(band => Object.values(band[agent]).every(g => g.meetsTarget));
  }
  return { results, qualifies };
}
