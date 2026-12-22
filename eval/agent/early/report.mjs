import { isDeepStrictEqual as same } from 'node:util';
import { record as grade, verify as validate } from '../precheck/report.mjs';
import { testSummary, testTiming } from '../../../profiles/test-request.mjs';
import { verifyAttempts } from '../desk/account.mjs';

const saved = a => a.tool === 'write_file' && a.ok;
const checked = a => a.tool === 'check' && a.received;
const count = (rows, test) => rows.filter(test).length;
const needsBefore = t => /^suite-code-0[135]$/.test(t.id);
const named = t => /^suite-code-0[123]$/.test(t.id);
const known = t => t.status !== 'unmetered';
const before = t => {
  const first = t.tools.findIndex(saved);
  return first >= 0 && (t.early?.timing === 'before' && t.early.failed > 0 ||
    t.tools.slice(0, first).some(a => checked(a) && !a.ok));
};
const after = t => {
  const last = t.tools.findLastIndex(saved);
  return last >= 0 && t.tools.slice(last + 1).some(a => checked(a) && a.ok);
};

export function verifiedFix(t) {
  return t.executable && after(t) && (!needsBefore(t) || before(t));
}

function select(item, arm) {
  if (arm !== 'optimized') return null;
  const timing = testTiming(item.request);
  const allowed = item.file ? (needsBefore(item) ? 'before' : null) : item.inline ? null : 'now';
  if (timing && timing !== allowed) throw new Error('Unexpected test timing.');
  return timing;
}

// The starting file fails the first public case and passes the second.
// Only the mixed companion suite contains a failing test of its own.
export function validateProof(item, arm, trial) {
  const timing = select(item, arm);
  let proof = null;
  if (timing && trial.calls.length) {
    const passed = (item.report === 'focus' || !item.report ? 6 : 55) + Number(!!item.file);
    const failed = Number(item.report === 'mixed') + Number(!!item.file);
    const text = testSummary({ passed, failed, skipped: 0, cancelled: 0, todo: 0, total: passed + failed });
    proof = { timing, passed, failed, bytes: Buffer.byteLength(text) };
  }
  if (!Object.hasOwn(trial, 'early') || !same(trial.early, proof)) throw new Error('Invalid early test evidence.');
}

function action(a, item, calls) {
  if (Array.isArray(a) || !Number.isSafeInteger(a.bytes) || a.bytes < 0) throw new Error('Invalid tool size.');
  const { received, passes, ...basic } = a;
  if (a.tool !== 'check' || passes === undefined) {
    if (!same(a, basic) || a.tool === 'check' && a.ok) throw new Error('Unexpected report fields.');
    return basic;
  }
  const total = item.report === 'focus' || !item.report ? 6 : 55;
  if (typeof received !== 'boolean' || received && calls < 2 || typeof a.ok !== 'boolean' ||
      !Number.isSafeInteger(a.bytes) || a.bytes <= 0 || !Number.isSafeInteger(passes) ||
      (item.file ? a.ok ? passes !== total + 2 : ![total, total + 1].includes(passes) :
        passes !== total || a.ok !== (item.report !== 'mixed'))) throw new Error('Invalid test results.');
  // In the existing document grader a verified read is the source of
  // truth. Here that source is a received test result, even on failure.
  return item.file ? basic : { ...basic, tool: 'read_file', ok: received };
}

function project(study, blocks, scored) {
  const tasks = new Map(study.items.map(t => [t.id, t]));
  return blocks.map((b, i) => ({ ...b, trials: b.trials.map(t => {
    if (Object.hasOwn(t, 'shownAt') || Object.hasOwn(t, 'consulted')) throw new Error('Unexpected source.');
    const item = tasks.get(t.id);
    if (!item || Array.isArray(t) || !Array.isArray(t.calls)) throw new Error('Invalid item.');
    validateProof(item, study.blocks[i].arm, t);
    const { early, ...trial } = t;
    if (!known(t)) return { ...trial, shownAt: null };
    if (!Array.isArray(t.tools) || Object.keys(t.tools).length !== t.tools.length) throw new Error('Invalid tools.');
    const tools = t.tools.map(a => {
      const result = action(a, item, t.calls.length);
      if (!item.file && ['search', 'read_file'].includes(a.tool)) return { ...result, bytes: 0 };
      return result;
    });
    // Translate an initial source to the frozen grader's read convention
    // only in this copy. No synthetic tool or provider calls are published.
    if (early && !item.file) tools.unshift({ tool: 'read_file', ok: true, bytes: early.bytes });
    const consulted = !!item.report && !item.file && (!!early || t.tools.some(checked));
    const copy = { ...trial, tools, shownAt: null, consulted };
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
      t.early = structuredClone(runs[i].trials[j].early);
      if (!known(t)) continue;
      delete t.consulted;
      t.tools = structuredClone(runs[i].trials[j].tools);
      if (t.id.startsWith('suite-code-')) {
        t.executable = t.grade;
        t.grade = verifiedFix(t);
        if (!t.grade) t.pass = false;
      }
    }
  }
  verify(study, data);
  return data;
}

const sawReport = t => !!t.early || known(t) && t.tools.some(checked);

function activity(rows) {
  const completed = rows.filter(known);
  const actions = completed.flatMap(t => t.tools);
  const reports = actions.filter(checked);
  const manual = count(actions, a => a.tool === 'check');
  const initial = rows.filter(t => t.early).map(t => t.early);
  // A failed first call still incurred a local check. It did not deliver
  // any verified context. Interrupted attempts lack manual histories.
  const earlyRuns = count(rows, t => t.selected);
  const sum = (list, prop) => list.reduce((n, a) => n + a[prop], 0);
  const bytes = sum(actions, 'bytes') + sum(initial, 'bytes');
  if (!Number.isSafeInteger(bytes)) throw new Error('Invalid tool sizes.');
  return {
    sessions: count(rows, sawReport), checks: manual + earlyRuns, manual, earlyRuns, early: initial.length,
    earlyOnly: count(completed, t => t.early && t.status === 'complete' && t.calls.length === 1),
    repeated: count(completed, t => {
      if (!t.early) return false;
      const first = t.tools.findIndex(saved);
      return t.tools.some((a, i) => checked(a) && (first < 0 || i < first));
    }),
    delivered: reports.length + initial.length,
    failed: count(reports, a => !a.ok) + count(initial, a => a.failed > 0),
    lines: sum(reports, 'passes') + sum(initial, 'passed'),
    bytes, reportBytes: sum(reports, 'bytes') + sum(initial, 'bytes'),
    executable: count(completed, t => t.executable),
    before: count(completed.filter(needsBefore), before), after: count(completed, after),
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
        const subsets = code ? { beforeAndAfter: needsBefore, afterOnly: t => !needsBefore(t), named, unnamed: t => !named(t) } :
          { selfContained: t => tasks.get(t.id).inline, ...Object.fromEntries(['focus', 'mixed', 'green']
            .map(kind => [kind, t => tasks.get(t.id).report === kind])) };
        const trials = data.blocks.filter(b => b.agent === agent).flatMap(b => b.trials
          .filter(t => tasks.get(t.id).workload === name).map(t => ({
            ...t, arm: b.arm, repeat: b.repeat, selected: select(tasks.get(t.id), b.arm),
          })));
        for (const row of [g, ...g.byRepeat]) {
          for (const arm of ['baseline', 'optimized']) {
            const rows = trials.filter(t => t.arm === arm && (row === g || row.repeat === t.repeat));
            const s = row[arm];
            const detail = activity(rows);
            detail.requested = count(rows, t => !tasks.get(t.id).inline && sawReport(t));
            // Publish a small scorecard with actual counts only. Do not
            // surface the virtual file events used to verify report credit.
            const fields = ['attempts', 'first', 'success', 'firstAccuracy', 'eventualAccuracy',
              'input', 'cacheRead', 'cacheWrite', 'output', 'extraCost', 'variableCost', 'setup',
              'costPerSuccess', 'calls', 'statuses', 'unknownCalls'];
            const split = Object.fromEntries(Object.entries(subsets).map(([key, select]) => {
              const slice = rows.filter(select);
              return [key, { attempts: slice.length, first: count(slice, t => t.pass) }];
            }));
            row[arm] = { ...Object.fromEntries(fields.map(k => [k, s[k]])), ...detail, split };
          }
          const a = row.baseline, b = row.optimized;
          if (!a.requested || !b.requested) {
            row.inconclusive = true;
            row.reasons.push('Missing metered test output in a setup.');
          }
          if (!b.early) {
            row.inconclusive = true;
            row.reasons.push('No metered initial test result.');
          }
          if (study.selection.wrong !== 0) row.reasons.push('The selector ran a check at the wrong time.');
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
  return { results, qualifies, selection: study.selection };
}
