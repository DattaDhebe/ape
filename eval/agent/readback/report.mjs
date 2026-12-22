import { isDeepStrictEqual as same } from 'node:util';
import { testLine } from '../../../profiles/verified-save.mjs';
import { record as grade, verifiedFix, verify as validate } from '../suite/report.mjs';

const tagged = a => Object.hasOwn(a, 'via');
const manual = a => a.tool === 'check' && !tagged(a);
const saved = a => a.tool === 'write_file' && a.ok;
const dense = a => Array.isArray(a) && Object.keys(a).length === a.length &&
  Object.keys(a).every((key, i) => key === String(i));

function attached(action, via, item) {
  const { passes, received } = action;
  const total = item.report === 'focus' ? 8 : 57;
  if (!Number.isSafeInteger(passes) || passes < total - 2 || passes > total ||
      via === 'read' && passes !== total - 1 || typeof received !== 'boolean') {
    throw new Error('Invalid attached test results.');
  }
  const line = testLine({ total, passed: passes, failed: total - passes, skipped: 0, cancelled: 0, todo: 0 }, via === 'read' ? 'current' : 'after');
  const check = { tool: 'check', ok: passes === total, passes, bytes: Buffer.byteLength('\n' + line), received };
  if (!same(action, { ...check, via })) throw new Error('Invalid attached check.');
  return check;
}

// Keep execution order and receipt timing separate. A read and write proposed
// in one response can run in order but the model only sees the read *later*.
// No early credit unless a metered call saw the failure by the write proposal.
function timing(tools) {
  const first = tools.findIndex(saved);
  return (a, i) => i >= first || !a.received || a.receivedAt <= tools[first].at;
}
export function projectTrial(t, item, arm, scored) {
  if (Array.isArray(t) || !item) throw new Error('Invalid repair trial.');
  if (t.status === 'unmetered') {
    if (Object.hasOwn(t, 'tools')) throw new Error('Unexpected interrupted tool history.');
    return t;
  }
  if (!dense(t.tools)) throw new Error('Invalid tool history.');
  const timely = timing(t.tools);
  let started = false, due, previous = 0, last;
  const tools = t.tools.map((a, i) => {
    const { at, receivedAt, target, ...action } = a;
    if (Array.isArray(a) || !Number.isSafeInteger(at) || at < 1 || at < previous || at > t.calls.length) {
      throw new Error('Invalid execution turn.');
    }
    if (action.tool === 'check' && Object.hasOwn(action, 'passes')) {
      if (action.received ? !Number.isSafeInteger(receivedAt) || receivedAt <= at || receivedAt > t.calls.length :
        receivedAt !== null) throw new Error('Invalid test delivery turn.');
      if (!started && item.file && (action.ok || action.passes !== (item.report === 'focus' ? 7 : 56))) {
        throw new Error('Starting test results changed.');
      }
    } else if (Object.hasOwn(a, 'receivedAt')) throw new Error('Unexpected receipt.');
    if (due) {
      if (at !== previous || target !== undefined) throw new Error('Wrong attached turn.');
      const check = attached(action, due, item);
      if (due === 'save') last = check;
      due = undefined;
      if (!timely(a, i)) check.received = false;
      return check;
    }
    previous = at;
    if (tagged(action)) throw new Error('Unexpected attached check.');
    if (Object.hasOwn(a, 'target')) {
      if (!item.file || action.tool !== 'read_file' || !action.ok || target !== true) throw new Error('Unexpected target.');
      if (!started && arm === 'optimized') due = 'read';
      started = true;
    }
    if (saved(action)) {
      if (!item.file || action.bytes !== Buffer.byteLength('Saved.')) throw new Error('Invalid save receipt.');
      if (arm === 'optimized') due = 'save';
      started = true;
    }
    if (manual(action) && Object.hasOwn(action, 'passes')) {
      if (!timely(a, i)) action.received = false;
      started = true;
    }
    return action;
  });
  if (due) throw new Error('Missing attached check.');
  if (scored && last && last.ok !== t.publicPassed) throw new Error('Final public check disagrees with the saved file.');
  return { ...t, tools };
}

function project(study, blocks, scored) {
  if (!dense(blocks)) throw new Error('Invalid blocks.');
  const items = new Map(study.items.map(t => [t.id, t]));
  return blocks.map((b, i) => {
    if (Array.isArray(b) || !dense(b.trials)) throw new Error('Invalid block.');
    const trials = b.trials.map(t => projectTrial(t, items.get(t.id), study.blocks[i].arm, scored));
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
  const totals = { manual: 0, attached: 0, seen: 0, prior: 0, post: 0, extra: 0,
    repeated: 0, strict: 0, ready: 0, late: 0 };
  for (const t of rows) {
    if (t.status === 'unmetered') continue;
    let post = false, repeated = false;
    for (const a of t.tools) {
      if (manual(a)) {
        totals.manual++;
        if (post) repeated = true;
      } else if (tagged(a)) {
        totals.attached++;
        if (a.via === 'save') post = true;
        else if (/[246]$/.test(t.id)) totals.extra++;
        if (!a.received) continue;
        totals.seen++;
        if (a.via === 'read') totals.prior++;
        else totals.post++;
      }
    }
    if (repeated) totals.repeated++;
    if (t.tools.some(a => a.tool === 'check' && a.received)) totals.ready++;
    const timely = timing(t.tools);
    totals.late += t.tools.filter((a, i) => !timely(a, i)).length;
    if (t.pass && (!code || verifiedFix({ ...t, tools: t.tools.filter((a, i) => !tagged(a) && timely(a, i)) }))) totals.strict++;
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
        if (name !== 'code') continue;
        const missing = group.byRepeat.filter(r => !r.optimized.prior || !r.optimized.post);
        if (!missing.length) continue;
        for (const row of [group, ...missing]) {
          row.inconclusive = true;
          row.meetsTarget = false;
          row.reasons.push('Missing metered read or save feedback in a repeat.');
        }
      }
    }
  }
  for (const agent of Object.keys(qualifies)) {
    qualifies[agent] = Object.values(results).every(band => Object.values(band[agent]).every(g => g.meetsTarget));
  }
  return { results, qualifies };
}
