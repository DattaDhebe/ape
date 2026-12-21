import { record as grade } from '../precheck/report.mjs';
import { outcomes } from '../precheck/outcomes.mjs';
import { tip } from '../../../profiles/snippet.mjs';

const code = id => /^snippet-code-0[1-8]$/.test(id);
export const requested = id => code(id) && Number(id.at(-1)) % 2 === 1;
const saved = a => a.tool === 'write_file' && a.ok;
export function checkedAfterSave(actions) {
  const last = actions.findLastIndex(saved);
  return last >= 0 && actions.slice(last + 1).some(a => a.tool === 'check' && a.ok);
}

function projectTools(trial) {
  return trial.tools.map(action => {
    if (action.tool !== 'write_file') return action;
    const { partial, ...rest } = action;
    if (typeof partial !== 'boolean') throw new Error('Missing edit mode.');
    return rest;
  });
}

// Reuse the checked workspace grader on both write modes. Only the
// operation-mode bit is extra. No file content or edit text is exported.
export async function record(study, runs, panel) {
  const plain = runs.map(b => ({ ...b, trials: b.trials.map(t => t.status === 'unmetered' ? t :
    { ...t, tools: projectTools(t) }) }));
  const data = await grade(study, plain, panel);
  for (const [i, block] of data.blocks.entries()) {
    for (const [j, t] of block.trials.entries()) {
      if (t.status === 'unmetered') continue;
      t.tools = structuredClone(runs[i].trials[j].tools);
      if (code(t.id)) {
        t.executable = t.grade;
        if (requested(t.id) && !checkedAfterSave(t.tools)) t.grade = t.pass = false;
      }
    }
  }
  verify(study, data);
  return data;
}

function project(study, t) {
  if (t.status === 'unmetered') return t;
  const tools = projectTools(t);
  if (!code(t.id)) return { ...t, tools };
  const { executable, ...row } = t;
  const item = study.items.find(item => item.id === t.id);
  if (typeof executable !== 'boolean' || executable && (t.empty || t.publicPassed !== true) ||
      t.grade !== (executable && (!requested(t.id) || checkedAfterSave(tools)))) {
    throw new Error('Invalid credit for an edit or requested check.');
  }
  if (t.shownAt !== null && !tools.some(a => a.tool === 'read_file' && a.ok &&
      a.bytes === Buffer.byteLength(item.files[item.file]) + Buffer.byteLength(tip))) {
    throw new Error('Missing read and tip.');
  }
  return { ...row, tools };
}

const count = (rows, f) => rows.filter(f).length;
function activity(trials) {
  const known = trials.filter(t => t.status !== 'unmetered');
  const writes = known.flatMap(t => t.tools.filter(a => a.tool === 'write_file'));
  const slice = rows => ({ attempts: rows.length, first: count(rows, t => t.pass) });
  return {
    partial: count(writes, a => a.partial), rejected: count(writes, a => a.partial && !a.ok),
    full: count(writes, a => !a.partial), fullRejected: count(writes, a => !a.partial && !a.ok),
    targeted: count(known, t => t.tools.some(a => saved(a) && a.partial)),
    targetedPass: count(known, t => t.pass && t.tools.some(a => saved(a) && a.partial)),
    executable: count(known, t => t.executable), verified: count(known, t => checkedAfterSave(t.tools)),
    missedCheck: count(known, t => t.executable && !t.grade),
    asked: slice(trials.filter(t => requested(t.id))),
    implicit: slice(trials.filter(t => !requested(t.id))),
    named: slice(trials.filter(t => Number(t.id.at(-1)) <= 4)),
    unnamed: slice(trials.filter(t => Number(t.id.at(-1)) > 4)),
  };
}

export function verify(study, data) {
  const blocks = data.blocks.map(b => ({ ...b, trials: b.trials.map(t => project(study, t)) }));
  const report = outcomes(study, { ...data, blocks });
  for (const band of Object.values(report.results)) {
    for (const [agent, groups] of Object.entries(band)) {
      const group = groups.code;
      for (const row of [group, ...group.byRepeat]) {
        for (const arm of ['baseline', 'optimized']) {
          const trials = data.blocks.filter(b => b.agent === agent && b.arm === arm &&
            (row === group || b.repeat === row.repeat)).flatMap(b => b.trials.filter(t => code(t.id)));
          row[arm].edits = activity(trials);
        }
        for (const slice of ['asked', 'implicit', 'named', 'unnamed']) {
          if (row.optimized.edits[slice].first < row.baseline.edits[slice].first) {
            row.reasons.push('Fewer passes on ' + slice + ' requests.');
            row.meetsTarget = false;
          }
        }
      }
      if (group.byRepeat.some(r => !r.meetsTarget)) group.meetsTarget = false;
      if (!group.meetsTarget) report.qualifies[agent] = false;
    }
  }
  return report;
}
