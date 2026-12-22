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
      via === 'before' && passes !== total - 1 || typeof received !== 'boolean') {
    throw new Error('Invalid attached test results.');
  }
  const line = testLine({ total, passed: passes, failed: total - passes, skipped: 0, cancelled: 0, todo: 0 }, via);
  const check = { tool: 'check', ok: passes === total, passes, bytes: Buffer.byteLength('\n' + line), received };
  if (!same(action, { ...check, via })) throw new Error('Invalid attached check.');
  return check;
}

// Discover the required positions from the actual saves, independently
// of which events claim to be attached. Only a real earlier run replaces
// the first check, even if its output never reached a metered follow-up.
function projectTrial(t, item, arm, scored) {
  if (Array.isArray(t) || !item) throw new Error('Invalid paired trial.');
  if (t.status === 'unmetered') {
    if (Object.hasOwn(t, 'tools')) throw new Error('Unexpected interrupted tool history.');
    return t;
  }
  if (!dense(t.tools)) throw new Error('Invalid tool history.');
  const positions = new Map();
  let tested = false, last = -1;
  for (const [i, a] of t.tools.entries()) {
    if (Array.isArray(a)) throw new Error('Invalid tool event.');
    if (manual(a) && Object.hasOwn(a, 'passes')) tested = true;
    if (!saved(a)) continue;
    if (!item.file || a.bytes !== Buffer.byteLength('Saved.')) throw new Error('Invalid save receipt.');
    if (arm !== 'optimized') continue;
    if (i + 1 >= t.tools.length) throw new Error('Missing check after save.');
    if (last === -1 && !tested) {
      if (i === 0 || t.tools[i - 1].received !== t.tools[i + 1].received) {
        throw new Error('Missing or mismatched checks around the first save.');
      }
      positions.set(i - 1, 'before');
    }
    last = i + 1;
    positions.set(last, 'after');
  }
  const tools = t.tools.map((a, i) => {
    if (positions.has(i)) return attached(a, positions.get(i), item);
    if (tagged(a)) throw new Error('Unexpected attached check.');
    return a;
  });
  if (scored && last >= 0 && tools[last].ok !== t.publicPassed) {
    throw new Error('Last attached check disagrees with the saved file.');
  }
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
    repeated: 0, strict: 0, ready: 0 };
  for (const t of rows) {
    if (t.status === 'unmetered') continue;
    let post = false, repeated = false;
    for (const a of t.tools) {
      if (manual(a)) {
        totals.manual++;
        if (post) repeated = true;
      } else if (tagged(a)) {
        totals.attached++;
        if (a.via === 'after') post = true;
        else if (/[246]$/.test(t.id)) totals.extra++;
        if (!a.received) continue;
        totals.seen++;
        if (a.via === 'before') totals.prior++;
        else totals.post++;
      }
    }
    if (repeated) totals.repeated++;
    if (t.tools.some(a => a.tool === 'check' && a.received)) totals.ready++;
    if (t.pass && (!code || verifiedFix({ ...t, tools: t.tools.filter(a => !tagged(a)) }))) totals.strict++;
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
          }
        }
        if (name !== 'code') continue;
        const missing = group.byRepeat.filter(r => !r.optimized.seen);
        if (!missing.length) continue;
        for (const row of [group, ...missing]) {
          row.inconclusive = true;
          row.meetsTarget = false;
          row.reasons.push('No metered attached test result in at least one repeat.');
        }
      }
    }
  }
  for (const agent of Object.keys(qualifies)) {
    qualifies[agent] = Object.values(results).every(band => Object.values(band[agent]).every(g => g.meetsTarget));
  }
  return { results, qualifies, selection: study.selection };
}
