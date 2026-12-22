import { isDeepStrictEqual as same } from 'node:util';
import { blind } from '../report.mjs';
import { firstCue } from '../readback/opportunity.mjs';
import { projectTrial } from '../readback/report.mjs';
import { record as grade, verifiedFix, verify as validate } from '../suite/report.mjs';

const list = a => Array.isArray(a) && Object.keys(a).length === a.length &&
  Object.keys(a).every((k, i) => k === String(i));
const known = t => t.status !== 'unmetered';
const sides = ['baseline', 'optimized'];

// Independently reconstruct the first eligible save from completed checks,
// including manual runs. Validate the underlying count line with the frozen
// receipt grader, then charge the full measured size in every comparison.
function project(t, item, arm, scored) {
  const mode = arm === 'baseline' ? 'baseline' : 'optimized';
  if (!known(t) || !item?.file) return projectTrial(t, item, mode, scored);
  if (!list(t.tools)) throw new Error('Invalid recovery history.');
  // Re-running the fixed suite on the same file must give the same count,
  // whether the host or the model initiated that run.
  const total = item.report === 'focus' ? 8 : 57;
  let passes = total - 1, saved = false;
  for (const a of t.tools) {
    if (a.tool === 'write_file' && a.ok) {
      passes = undefined;
      saved = true;
    }
    if (a.tool !== 'check' || !Number.isSafeInteger(a.passes)) continue;
    if (passes !== undefined && passes !== a.passes) throw new Error('Inconsistent test counts on unchanged code.');
    passes = a.passes;
  }
  if (scored && saved && passes !== undefined && (passes === total) !== t.publicPassed) {
    throw new Error('Final test run disagrees with the saved file.');
  }
  if (arm !== 'optimized') return projectTrial(t, item, mode, scored);
  const cue = firstCue(t.tools, 'early');
  if (!cue) return projectTrial(t, item, mode, scored);
  const i = t.tools.indexOf(cue);
  const prior = t.tools.slice(0, i).findLast(a => a.tool === 'check' && Number.isSafeInteger(a.passes));
  const change = cue.passes === prior.passes ? 'stayed the same' : 'fell';
  const note = '\nThe pass count ' + change + '. Compare a failing case with the requested behavior before editing again.';
  if (!Number.isSafeInteger(cue.bytes) || Array.isArray(cue) || Array.isArray(t)) throw new Error('Invalid note.');
  const tools = t.tools.with(i, { ...cue, bytes: cue.bytes - Buffer.byteLength(note) });
  const trial = projectTrial({ ...t, tools }, item, mode, scored);
  trial.tools[i].bytes = cue.bytes;
  return trial;
}

function prepare(study, blocks, scored) {
  if (!list(blocks) || blocks.length !== study.blocks.length) throw new Error('Missing study blocks.');
  const items = new Map(study.items.map(t => [t.id, t]));
  return blocks.map((block, i) => {
    const { arm, schedule } = study.blocks[i];
    if (!['baseline', 'counts', 'optimized'].includes(arm) || Array.isArray(block) ||
        !list(block.trials) || block.trials.length !== schedule.length ||
        (scored ? block.arm !== arm : !same(Object.keys(block), ['trials']))) throw new Error('Invalid recovery block.');
    const trials = block.trials.map((t, j) => project(t, items.get(schedule[j].id), arm, scored));
    return { ...block, trials };
  });
}

// The two-arm grader sees a subset of the original schedule. Its arm names
// denote the left and right sides of a comparison, never tool permissions.
function pair(study, arms) {
  const indices = study.blocks.flatMap((b, i) => arms.includes(b.arm) ? [i] : []);
  const blocks = indices.map(i => {
    const block = study.blocks[i];
    return { ...block, arm: sides[arms.indexOf(block.arm)] };
  });
  return { subset: { ...study, blocks }, indices };
}

export async function record(study, runs, panel) {
  const trials = prepare(study, runs, false);
  const blinded = blocks => blind(study.items, blocks.map(b => ({ trials: b.trials.filter(known) }))).map(t => t.key);
  if (!list(panel) || !same(panel.map(r => r.key), blinded(trials))) throw new Error('Invalid writing panel.');
  const data = { blocks: [], reviews: panel.map(r => r.votes) };
  for (const right of ['counts', 'optimized']) {
    const { indices, subset } = pair(study, ['baseline', right]);
    const inputs = indices.map(i => trials[i]);
    const keys = new Set(blinded(inputs));
    const reviews = panel.flatMap((r, i) => keys.has(r.key) ? [i] : []);
    const graded = await grade(subset, inputs, reviews.map(i => panel[i]));
    for (const [n, b] of graded.blocks.entries()) {
      const i = indices[n];
      b.arm = study.blocks[i].arm;
      for (const [j, t] of b.trials.entries()) {
        if (known(t)) t.tools = structuredClone(runs[i].trials[j].tools);
        if (Object.hasOwn(t, 'review')) t.review = reviews[t.review];
      }
      if (data.blocks[i] && !same(data.blocks[i], b)) throw new Error('Inconsistent baseline grades.');
      data.blocks[i] = b;
    }
  }
  verify(study, data);
  return data;
}

function activity(rows, arm, code) {
  const totals = { manual: 0, attached: 0, seen: 0, prior: 0, post: 0, extra: 0,
    repeated: 0, strict: 0, ready: 0, late: 0, eligible: 0, notes: 0, noteReceived: 0,
    laterCalls: 0, postSuccess: 0, receivedSuccess: 0 };
  for (const { raw, trial } of rows) {
    if (!known(trial)) continue;
    let afterSave = false, repeated = false;
    if (raw.tools.some(a => a.tool === 'check' && a.received)) totals.ready++;
    for (const [i, a] of raw.tools.entries()) {
      if (a.tool !== 'check') continue;
      if (a.received && !trial.tools[i].received) totals.late++;
      if (!a.via) {
        totals.manual++;
        if (afterSave) repeated = true;
        continue;
      }
      totals.attached++;
      if (a.via === 'save') afterSave = true;
      else if (/[246]$/.test(trial.id)) totals.extra++;
      if (a.received) {
        totals.seen++;
        if (a.via === 'read') totals.prior++;
        else totals.post++;
      }
    }
    if (repeated) totals.repeated++;
    const manual = trial.tools.filter((a, i) => !raw.tools[i].via);
    if (trial.pass && (!code || verifiedFix({ ...trial, tools: manual }))) totals.strict++;
    const cue = firstCue(raw.tools, 'early');
    if (!cue) continue;
    totals.eligible++;
    totals.laterCalls += trial.calls.length - cue.at;
    if (trial.pass) totals.postSuccess++;
    if (arm !== 'optimized') continue;
    totals.notes++;
    if (cue.received) {
      totals.noteReceived++;
      if (trial.pass) totals.receivedSuccess++;
    }
  }
  return totals;
}

function exposure(group, missing, reason) {
  const gaps = group.byRepeat.filter(missing);
  if (!gaps.length) return;
  for (const row of [group, ...gaps]) {
    row.inconclusive = true;
    row.meetsTarget = false;
    row.reasons.push(reason);
  }
}

function compare(study, data, projected, arms) {
  const { subset, indices } = pair(study, arms);
  // Compact review IDs inside the pair while keeping the one anonymous
  // global review for any repeated answer. Validation checks owner and votes.
  const ids = new Map();
  const blocks = indices.map((i, n) => ({
    ...projected[i], arm: subset.blocks[n].arm,
    trials: projected[i].trials.map(t => {
      if (!Object.hasOwn(t, 'review')) return t;
      if (!ids.has(t.review)) ids.set(t.review, ids.size);
      return { ...t, review: ids.get(t.review) };
    }),
  }));
  const reviews = [...ids.keys()].map(i => data.reviews[i]);
  const { results, qualifies } = validate(subset, { blocks, reviews });
  const tasks = new Map(study.items.map(t => [t.id, t.workload]));
  for (const band of Object.values(results)) {
    for (const [agent, groups] of Object.entries(band)) {
      for (const [name, group] of Object.entries(groups)) {
        for (const row of [group, ...group.byRepeat]) {
          const [left, right] = arms.map((arm, k) => {
            const rows = [];
            for (const [i, b] of projected.entries()) {
              if (b.agent !== agent || b.arm !== arm || row !== group && b.repeat !== row.repeat) continue;
              for (const [j, trial] of b.trials.entries()) {
                if (tasks.get(trial.id) === name) rows.push({ trial, raw: data.blocks[i].trials[j] });
              }
            }
            Object.assign(row[sides[k]], activity(rows, arm, name === 'code'));
            return rows.map(r => r.trial);
          });
          if (!same(left.map(t => t.id), right.map(t => t.id))) throw new Error('Mismatched projects.');
          row.lost = left.filter((t, i) => t.pass && !right[i].pass).length;
          row.gained = right.filter((t, i) => t.pass && !left[i].pass).length;
          if (row.lost) {
            row.meetsTarget = false;
            row.reasons.push('A matched first pass was lost.');
          }
        }
        if (name === 'code') {
          exposure(group, r => arms.some((arm, k) => arm !== 'baseline' &&
            (!r[sides[k]].prior || !r[sides[k]].post)), 'Missing metered read or save feedback in a repeat.');
          if (arms[1] === 'optimized') {
            exposure(group, r => !r.optimized.noteReceived, 'No metered recovery reminder in a repeat.');
          }
          if (arms[0] === 'counts') {
            exposure(group, r => !r.baseline.eligible, 'No eligible control save in a repeat.');
          }
        } else if (arms[0] === 'counts') {
          exposure(group, () => true, 'This control workload cannot receive a recovery reminder.');
        }
        if (group.byRepeat.some(r => r.meetsTarget !== group.meetsTarget)) group.inconclusive = true;
        group.meetsTarget &&= !group.inconclusive && group.byRepeat.every(r => r.meetsTarget);
      }
    }
  }
  for (const agent of Object.keys(qualifies)) {
    qualifies[agent] = Object.values(results).every(band => Object.values(band[agent]).every(g => g.meetsTarget));
  }
  return { results, qualifies };
}

export function verify(study, data) {
  if (Array.isArray(data) || !same(Object.keys(data).sort(), ['blocks', 'reviews']) ||
      !list(data.reviews)) throw new Error('Unexpected recovery evidence.');
  const projected = prepare(study, data.blocks, true);
  const used = new Set();
  for (const block of projected) {
    for (const { review } of block.trials) {
      if (review === undefined) continue;
      if (!Number.isSafeInteger(review) || review < 0 || review >= data.reviews.length) throw new Error('Invalid review.');
      used.add(review);
    }
  }
  if (used.size !== data.reviews.length) throw new Error('Unused writing votes.');
  return {
    ...compare(study, data, projected, ['baseline', 'optimized']),
    counts: compare(study, data, projected, ['baseline', 'counts']),
    reminder: compare(study, data, projected, ['counts', 'optimized']),
  };
}
