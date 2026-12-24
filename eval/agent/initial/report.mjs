import { projectTrial } from '../readback/report.mjs';
import { isDeepStrictEqual as same } from 'node:util';
import { testLine } from '../../../profiles/verified-save.mjs';
import { record as grade, verifiedFix, verify as validate } from '../suite/report.mjs';

const tagged = a => Object.hasOwn(a, 'via');
const manual = a => a.tool === 'check' && !tagged(a);
const ran = a => manual(a) && Object.hasOwn(a, 'passes');
const saved = a => a.tool === 'write_file' && a.ok;
const dense = a => Array.isArray(a) && Object.keys(a).length === a.length &&
  Object.keys(a).every((key, i) => key === String(i));

// Require a single attachment in the same tool result as the first
// eligible source read. The frozen timing checker still validates its
// receipt, original flags and position relative to the first save.
export function trial(t, item, arm, scored) {
  if (!item || !['baseline', 'optimized'].includes(arm) ||
      !dense(t.calls) || t.calls.some(c => c.output > 2048)) throw new Error('Unexpected attempt.');
  if (t.status === 'unmetered') return projectTrial(t, item, 'baseline', scored);
  if (!dense(t.tools)) throw new Error('Invalid tool record.');
  const first = t.tools.findIndex(a => a.target || saved(a) || ran(a));
  const due = arm === 'optimized' && first >= 0 && t.tools[first].target ? first + 1 : -1;
  if (due === t.tools.length) throw new Error('Missing initial test.');
  const tools = t.tools.map((a, i) => {
    if (i !== due) {
      if (tagged(a)) throw new Error('Unexpected automatic test.');
      return a;
    }
    const total = item.report === 'focus' ? 8 : 57;
    const counts = { total, passed: total - 1, failed: 1, skipped: 0, cancelled: 0, todo: 0 };
    const { received, receivedAt } = a;
    const check = { tool: 'check', ok: false, passes: total - 1,
      bytes: Buffer.byteLength('\n' + testLine(counts, 'current')), at: t.tools[first].at, received, receivedAt };
    if (!same(a, { ...check, via: 'read' })) throw new Error('Incorrect initial result.');
    return check;
  });
  const clean = projectTrial({ ...t, tools }, item, 'baseline', scored);
  if (scored && item.file) {
    const last = t.tools.findLastIndex(saved);
    if (last >= 0 && t.tools.slice(last + 1).some(a => ran(a) &&
        a.ok !== t.publicPassed)) throw new Error('Inconsistent final public check.');
  }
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

export async function record(study, runs, panel) {
  const data = await grade(study, project(study, runs, false), panel);
  for (const [i, block] of data.blocks.entries()) {
    for (const [j, t] of block.trials.entries()) {
      if (t.status !== 'unmetered') t.tools = structuredClone(runs[i].trials[j].tools);
    }
  }
  verify(study, data);
  return data;
}

function activity(rows, code) {
  const totals = { manual: 0, attached: 0, seen: 0, requestedEarly: 0, extra: 0, repeated: 0, strict: 0, late: 0, onlyEarly: 0 };
  for (const t of rows) {
    if (t.status === 'unmetered') continue;
    const first = t.tools.findIndex(saved);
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
    else totals.onlyEarly++;
  }
  return totals;
}

export function verify(study, data) {
  const { results, qualifies } = validate(study, { ...data, blocks: project(study, data.blocks, true) });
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
        if (name !== 'code') {
          for (const row of [group, ...group.byRepeat]) {
            row.meetsTarget = false;
            row.reasons.push('Read-only control. This policy cannot activate here.');
          }
          continue;
        }
        const missing = group.byRepeat.filter(r => !r.optimized.requestedEarly);
        if (!missing.length) continue;
        for (const row of [group, ...missing]) {
          row.inconclusive = true;
          row.meetsTarget = false;
          row.reasons.push('Missing timely metered initial test results in a repeat.');
        }
      }
    }
  }
  for (const agent of Object.keys(qualifies)) {
    qualifies[agent] = Object.values(results).every(band => Object.values(band[agent]).every(g => g.meetsTarget));
  }
  return { results, qualifies };
}
