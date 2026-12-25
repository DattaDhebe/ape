import { projectTrial } from '../readback/report.mjs';
import { isDeepStrictEqual as same } from 'node:util';
import { testLine } from '../../../profiles/verified-save.mjs';
import { verifiedFix } from '../suite/report.mjs';
import { record as grade, verify as validate } from '../precheck/report.mjs';
import { verifyAttempts } from '../desk/account.mjs';

const tagged = a => Object.hasOwn(a, 'via');
const manual = a => a.tool === 'check' && !tagged(a);
const ran = a => manual(a) && Object.hasOwn(a, 'passes');
const saved = a => a.tool === 'write_file' && a.ok;
const dense = a => Array.isArray(a) && Object.keys(a).length === a.length &&
  Object.keys(a).every((key, i) => key === String(i));

// Attribute checks to actual tool turns. An early report delivered after
// the call proposing the first edit cannot inform that edit.
export function trial(t, item, arm, scored) {
  if (!item || !['baseline', 'optimized'].includes(arm) ||
      !dense(t.calls) || t.calls.some(c => c.output > 2048)) throw new Error('Unexpected attempt.');
  if (t.status === 'unmetered') return { ...projectTrial(t, item, 'baseline', scored), shownAt: null };
  if (!dense(t.tools)) throw new Error('Invalid tool record.');
  const first = t.tools.findIndex(a => a.target || saved(a) || ran(a));
  const write = t.tools.findIndex(saved);
  const readDue = arm === 'optimized' && first >= 0 && t.tools[first].target ? first + 1 : -1;
  const saveDue = arm === 'optimized' && write >= 0 ? write + 1 : -1;
  if ([readDue, saveDue].includes(t.tools.length)) throw new Error('Missing automatic test.');
  const total = item.file ? (item.report === 'focus' ? 8 : 57) : 55;
  const tools = t.tools.map((a, i) => {
    const via = i === readDue ? 'read' : i === saveDue ? 'save' : null;
    if (!via) {
      if (tagged(a)) throw new Error('Unexpected automatic test.');
      return a;
    }
    const { received, receivedAt, passes } = a;
    if (via === 'read' && passes !== total - 1) throw new Error('Incorrect initial result.');
    const counts = { total, passed: passes, failed: total - passes, skipped: 0, cancelled: 0, todo: 0 };
    const line = testLine(counts, via === 'read' ? 'current' : 'after');
    const check = { tool: 'check', ok: passes === total, passes, bytes: Buffer.byteLength('\n' + line),
      at: t.tools[i - 1].at, received, receivedAt };
    if (!same(a, { ...check, via })) throw new Error('Incorrect automatic test.');
    return check;
  });
  const clean = projectTrial({ ...t, tools }, item, 'baseline', scored);
  if (scored && item.file) {
    const last = t.tools.findLastIndex(saved);
    if (last >= 0 && t.tools.slice(last + 1).some(a => ran(a) &&
        a.ok !== t.publicPassed)) throw new Error('Inconsistent final public check.');
  }
  if (Object.hasOwn(t, 'shownAt') || (item.file || item.inline) && t.consulted !== false ||
      t.consulted && t.calls.length < 2) throw new Error('Invalid consultation.');
  if (scored && item.file) {
    if (typeof t.executable !== 'boolean' || t.executable && (t.empty || !t.publicPassed) ||
        t.grade !== verifiedFix(clean)) throw new Error('Invalid verified fix.');
    delete clean.executable;
  }
  clean.shownAt = null;
  clean.tools = clean.tools.map(a => {
    const { received, passes, ...action } = a;
    if (a.tool !== 'check' || passes === undefined) {
      if (!same(a, action) || a.tool === 'check' && a.ok) throw new Error('Unexpected report.');
    } else if (typeof received !== 'boolean' || !Number.isSafeInteger(passes) ||
        passes < total - (item.file ? 2 : 0) || passes > total || a.ok !== (passes === total) || !a.bytes) {
      throw new Error('Invalid test results.');
    }
    return action;
  });
  return clean;
}

function project(study, blocks, scored) {
  if (!dense(blocks)) throw new Error('Invalid blocks.');
  const items = new Map(study.items.map(t => [t.id, t]));
  return blocks.map((b, i) => {
    if (Array.isArray(b) || !dense(b.trials)) throw new Error('Invalid block.');
    const trials = b.trials.map(t => trial(t, items.get(t.id), study.blocks[i].arm, scored));
    return { ...b, trials };
  });
}

// Keep the original action history for publication. Ignore a late initial
// receipt in the grading copy, as in projectTrial's independent validation.
function timed(tools) {
  const first = tools.findIndex(saved);
  return tools.map((a, i) => i < first && a.received && a.receivedAt > tools[first].at
    ? { ...a, received: false } : a);
}

export async function record(study, runs, panel) {
  const clean = project(study, runs, false);
  const data = await grade(study, clean, panel);
  for (const [i, block] of data.blocks.entries()) {
    for (const [j, t] of block.trials.entries()) {
      delete t.shownAt;
      if (t.status === 'unmetered') continue;
      t.tools = structuredClone(runs[i].trials[j].tools);
      if (t.id.startsWith('suite-code-')) {
        t.executable = t.grade;
        const raw = { ...t, tools: timed(t.tools) };
        t.grade = verifiedFix(raw);
        if (!t.grade) t.pass = false;
      }
    }
  }
  verify(study, data);
  return data;
}

function activity(rows, code) {
  const totals = { consulted: 0, executable: 0, after: 0, delivered: 0,
    savedChecks: 0, savedSeen: 0, laterSaves: 0, manual: 0, attached: 0, seen: 0, requestedEarly: 0, extra: 0, repeated: 0, strict: 0, late: 0, needsAutomatic: 0 };
  for (const t of rows) {
    if (t.status === 'unmetered') continue;
    const first = t.tools.findIndex(saved);
    const last = t.tools.findLastIndex(saved);
    if (t.consulted) totals.consulted++;
    if (t.executable) totals.executable++;
    totals.delivered += t.tools.filter(a => a.received).length;
    totals.laterSaves += Math.max(0, t.tools.filter(saved).length - 1);
    if (last >= 0 && t.tools.slice(last + 1).some(a => a.ok && a.received)) totals.after++;
    const save = t.tools.find(a => a.via === 'save');
    if (save) {
      totals.savedChecks++;
      if (save.received) totals.savedSeen++;
    }
    const before = first < 0 ? t.tools : t.tools.slice(0, first);
    const attached = before.find(tagged);
    const timely = a => !a.received || first < 0 || a.receivedAt <= t.tools[first].at;
    totals.manual += t.tools.filter(ran).length;
    if (attached) {
      totals.attached++;
      if (/[246]$/.test(t.id)) totals.extra++;
      if (attached.received && timely(attached)) {
        totals.seen++;
        if (first >= 0 && /[135]$/.test(t.id)) totals.requestedEarly++;
      }
      if (attached.received && !timely(attached)) totals.late++;
      if (before.some(ran)) totals.repeated++;
    }
    if (!t.pass) continue;
    const tools = t.tools.filter((a, i) => !tagged(a) && (i >= first || timely(a)));
    if (!code || verifiedFix({ ...t, tools })) totals.strict++;
    else totals.needsAutomatic++;
  }
  return totals;
}

export function verify(study, data) {
  const clean = project(study, data.blocks, true);
  validate(study, { ...data, blocks: clean });
  const blocks = clean.map(b => ({ ...b, trials: b.trials.map(({ shownAt, consulted, publicPassed, problem, ...t }) => t) }));
  const { results, qualifies } = verifyAttempts(study, { ...data, blocks });
  const workloads = new Map(study.items.map(t => [t.id, t.workload]));
  for (const band of Object.values(results)) {
    for (const [agent, groups] of Object.entries(band)) {
      for (const [name, group] of Object.entries(groups)) {
        for (const row of [group, ...group.byRepeat]) {
          for (const arm of ['baseline', 'optimized']) {
            const rows = data.blocks.filter(b => b.agent === agent && b.arm === arm &&
              (row === group || b.repeat === row.repeat)).flatMap(b => b.trials)
              .filter(t => workloads.get(t.id) === name);
            Object.assign(row[arm], activity(rows, name === 'code'));
            if (arm === 'baseline') continue;
            const prior = data.blocks.filter(b => b.agent === agent && b.arm === 'baseline' &&
              (row === group || b.repeat === row.repeat)).flatMap(b => b.trials)
              .filter(t => workloads.get(t.id) === name);
            // Both repeats have exactly one counterpart per project, in the same order.
            if (rows.some((t, i) => t.id !== prior[i]?.id)) throw new Error('Mismatched projects.');
            row.lost = rows.filter((t, i) => !t.pass && prior[i].pass).length;
            row.gained = rows.filter((t, i) => t.pass && !prior[i].pass).length;
            if (row.optimized.executable < row.baseline.executable) {
              row.meetsTarget = false;
              row.reasons.push('Fewer working fixes.');
            }
            if (row.lost) {
              row.meetsTarget = false;
              row.reasons.push('A matched first pass was lost.');
            }
          }
        }
        if (group.byRepeat.some(r => r.meetsTarget !== group.meetsTarget)) {
          group.inconclusive = true;
          group.meetsTarget = false;
        }
        if (name !== 'code') continue;
        const missing = group.byRepeat.filter(r => !r.optimized.requestedEarly || !r.optimized.savedSeen);
        if (!missing.length) continue;
        for (const row of [group, ...missing]) {
          row.inconclusive = true;
          row.meetsTarget = false;
          row.reasons.push('Missing timely starting or first save receipts in a repeat.');
        }
      }
    }
  }
  for (const agent of Object.keys(qualifies)) {
    qualifies[agent] = Object.values(results).every(band => Object.values(band[agent]).every(g => g.meetsTarget));
  }
  return { results, qualifies };
}
