import { isDeepStrictEqual as same } from 'node:util';
import { record as grade, verify as validate } from '../precheck/report.mjs';
import { verifyAttempts } from '../desk/account.mjs';
import { selection } from './policy.mjs';

const arms = ['baseline', 'optimized'];
const labels = ['right', 'wrong', 'other'];
const count = (rows, test) => rows.filter(test).length;
const known = t => t.status !== 'unmetered';
const saved = a => a.tool === 'write_file' && a.ok;
const read = a => ['read_file', 'search'].includes(a.tool) && a.ok && a.bytes > 0;
const checked = a => a.tool === 'check' && a.received === true;
const early = t => /^suite-code-0[135]$/.test(t.id);
const named = t => /^suite-code-0[123]$/.test(t.id);
const fromFile = item => item.workload !== 'code' && !item.inline && !!item.source;
const testReport = item => item.workload !== 'code' && !item.inline && !item.source && !!item.report;

function before(t) {
  const first = t.tools.findIndex(saved);
  return first > 0 && t.tools.slice(0, first).some(a => checked(a) && !a.ok);
}

function after(t) {
  const last = t.tools.findLastIndex(saved);
  return last >= 0 && t.tools.slice(last + 1).some(a => checked(a) && a.ok);
}

export function verifiedFix(t) {
  return t.executable && after(t) && (!early(t) || before(t));
}

// The document grader requires a successful lookup. Project only the
// requested source into that lookup, preserving every real tool and charge
// in the published ledger. A failing suite can itself be requested evidence.
function action(a, item, calls, source) {
  if (!Number.isSafeInteger(a.bytes) || a.bytes < 0 || saved(a) && !a.bytes) {
    throw new Error('Invalid tool size.');
  }
  const { received, passes, ...basic } = a;
  const code = item.workload === 'code';
  if (a.tool !== 'check' || passes === undefined) {
    if (!same(a, basic) || a.tool === 'check' && a.ok) throw new Error('Unexpected report fields.');
    return !code && !source && read(a) ? { ...basic, bytes: 0 } : basic;
  }
  const total = item.report === 'focus' || !item.report ? 6 : 55;
  if (typeof received !== 'boolean' || received && calls < 2 || typeof a.ok !== 'boolean' ||
      !a.bytes || !Number.isSafeInteger(passes) ||
      (code ? a.ok ? passes !== total + 2 : ![total, total + 1].includes(passes) :
        passes !== total || a.ok !== (item.report !== 'mixed'))) throw new Error('Invalid test results.');
  return code ? basic : { ...basic, tool: 'read_file', ok: testReport(item) && received };
}

function project(study, blocks, scored) {
  const tasks = new Map(study.items.map(t => [t.id, t]));
  return blocks.map(b => ({ ...b, trials: b.trials.map(t => {
    if (Object.hasOwn(t, 'shownAt') || Object.hasOwn(t, 'consulted')) throw new Error('Unexpected source.');
    const { source, ...copy } = t;
    copy.shownAt = null;
    if (!known(t)) {
      if (source !== null) throw new Error('Unknown delivery on interrupted attempt.');
      return copy;
    }
    const item = tasks.get(t.id);
    if (!item || !Array.isArray(t.tools) || typeof source !== 'boolean' ||
        source && (!fromFile(item) || t.calls.length < 2 || !t.tools.some(read))) {
      throw new Error('Invalid file delivery.');
    }
    copy.tools = t.tools.map(a => action(a, item, t.calls.length, source));
    copy.consulted = source || testReport(item) && t.tools.some(checked);
    if (scored && item.workload === 'code') {
      if (typeof t.executable !== 'boolean' || t.executable && (t.empty || t.publicPassed !== true) ||
          t.grade !== verifiedFix(t)) throw new Error('Invalid repair grade.');
      delete copy.executable;
    }
    if (scored && item.workload === 'classification') {
      if (!labels.includes(t.label) || (t.label === 'right') !== t.grade || t.empty && t.label !== 'other') {
        throw new Error('Invalid label outcome.');
      }
      delete copy.label;
    }
    return copy;
  }) }));
}

// The collector records sawSource after a metered follow-up. Extract the
// boolean from its private trailer without accepting extra payload fields.
function unpack(t) {
  if (Object.hasOwn(t, 'source') || Object.hasOwn(t, 'label')) throw new Error('Unexpected delivery fields.');
  if (!known(t)) return { ...t, source: null };
  const end = t.tools.at(-1);
  if (!end || !same(end, { source: end.source })) throw new Error('Invalid source trailer.');
  return { ...t, source: end.source, tools: t.tools.slice(0, -1) };
}

export async function record(study, runs, panel) {
  const trials = runs.map(b => ({ ...b, trials: b.trials.map(unpack) }));
  const data = await grade(study, project(study, trials, false), panel);
  const tasks = new Map(study.items.map(t => [t.id, t]));
  for (const [i, b] of data.blocks.entries()) {
    for (const [j, t] of b.trials.entries()) {
      const raw = trials[i].trials[j];
      delete t.shownAt;
      t.source = raw.source;
      if (!known(t)) continue;
      delete t.consulted;
      t.tools = structuredClone(raw.tools);
      const item = tasks.get(t.id);
      if (item.workload === 'code') {
        t.executable = t.grade;
        t.grade = verifiedFix(t);
        if (!t.grade) t.pass = false;
      } else if (item.workload === 'classification') {
        // A correct label still needs delivery and any required evidence
        // to count as a pass. Never publish the label or generated text.
        t.label = t.grade ? 'right' : item.labels.includes(raw.answer.trim()) ? 'wrong' : 'other';
      }
    }
  }
  verify(study, data);
  return data;
}

function activity(rows, name) {
  const complete = rows.filter(known);
  const actions = complete.flatMap(t => t.tools);
  const reports = actions.filter(checked);
  const bytes = list => list.reduce((n, t) => n + t.bytes, 0);
  const total = bytes(actions);
  if (!Number.isSafeInteger(total)) throw new Error('Invalid tool byte total.');
  return {
    initialInput: rows.some(t => !t.calls.length) ? null : rows.reduce((n, { calls: [c] }) =>
      n + c.input + c.cacheRead + c.cacheWrite, 0),
    activated: count(rows, t => t.topic), wrong: count(rows, t => t.topic && t.topic !== name),
    labels: Object.fromEntries(labels.map(key => [key, count(complete, t => t.label === key)])),
    sources: count(complete, t => t.source),
    requested: count(complete, t => (name === 'code' || testReport(t.item)) && t.tools.some(checked)),
    sessions: count(complete, t => t.tools.some(checked)), checks: count(actions, a => a.tool === 'check'),
    delivered: reports.length, failed: count(reports, a => !a.ok), lines: reports.reduce((n, a) => n + a.passes, 0),
    bytes: total, reportBytes: bytes(reports), executable: count(complete, t => t.executable),
    before: count(complete.filter(early), before), after: count(complete, after),
  };
}

const fields = ['attempts', 'first', 'success', 'firstAccuracy', 'eventualAccuracy',
  'input', 'cacheRead', 'cacheWrite', 'output', 'extraCost', 'variableCost', 'setup',
  'costPerSuccess', 'calls', 'statuses', 'unknownCalls'];

function compare(row, trials, name) {
  const subsets = name === 'code' ?
    { beforeAndAfter: early, afterOnly: t => !early(t), named, unnamed: t => !named(t) } :
    { selfContained: t => t.item.inline, fromFile: t => fromFile(t.item), testReport: t => testReport(t.item) };
  const paired = new Set(trials.filter(t => t.arm === 'baseline' && t.pass).map(t => t.repeat + '/' + t.id));
  const shared = count(trials, t => t.arm === 'optimized' && t.pass && paired.has(t.repeat + '/' + t.id));
  for (const arm of arms) {
    const rows = trials.filter(t => t.arm === arm);
    const s = row[arm];
    const split = Object.fromEntries(Object.entries(subsets).map(([key, select]) => {
      const slice = rows.filter(select);
      return [key, { attempts: slice.length, first: count(slice, t => t.pass) }];
    }));
    row[arm] = { ...Object.fromEntries(fields.map(k => [k, s[k]])), ...activity(rows, name),
      only: s.first - shared, split };
  }
  const a = row.baseline, b = row.optimized;
  for (const key of Object.keys(subsets)) {
    if (b.split[key].first < a.split[key].first) row.reasons.push('Fewer first passes for ' + key + '.');
  }
  if (b.executable < a.executable) row.reasons.push('Fewer working repairs.');
  if (a.wrong || b.wrong) row.reasons.push('Incorrect workload selection.');
  row.meetsTarget &&= !row.inconclusive && !row.reasons.length && row.savings >= 0.3 && b.first >= a.first;
}

export function verify(study, data) {
  const { falseSelections } = study;
  if (!Number.isSafeInteger(falseSelections) || falseSelections < 0 || falseSelections > 40) {
    throw new Error('Invalid abstention panel count.');
  }
  const clean = project(study, data.blocks, true);
  validate(study, { ...data, blocks: clean });
  const blocks = clean.map(b => ({ ...b, trials: b.trials.map(({ shownAt, consulted, publicPassed, problem, ...t }) => t) }));
  const report = verifyAttempts(study, { ...data, blocks });
  const tasks = new Map(study.items.map(t => [t.id, t]));
  // Recompute choices from the frozen policy. No answer, topic or control
  // label from the private run can direct the selector.
  for (const agent of Object.keys(report.qualifies)) {
    const all = data.blocks.filter(b => b.agent === agent).flatMap(({ arm, repeat, trials }) =>
      trials.map(t => {
        const item = tasks.get(t.id);
        const { topic } = selection(agent, arm, item);
        return { ...t, arm, repeat, topic, item };
      }));
    for (const band of Object.values(report.results)) {
      for (const [name, g] of Object.entries(band[agent])) {
        const trials = all.filter(t => t.item.workload === name);
        compare(g, trials, name);
        for (const row of g.byRepeat) compare(row, trials.filter(t => t.repeat === row.repeat), name);
        if (g.byRepeat.some(r => r.inconclusive || r.meetsTarget !== g.meetsTarget)) g.inconclusive = true;
        if (g.inconclusive || g.byRepeat.some(r => !r.meetsTarget)) g.meetsTarget = false;
        report.qualifies[agent] &&= g.meetsTarget;
      }
    }
  }
  // Independent controls constrain rollout without changing the measured
  // workload scores or suggesting that a missed control was a live task.
  if (falseSelections) {
    for (const agent of Object.keys(report.qualifies)) report.qualifies[agent] = false;
  }
  return { ...report, falseSelections };
}
