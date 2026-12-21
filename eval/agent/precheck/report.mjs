import { isDeepStrictEqual as same } from 'node:util';
import { categories } from '../checked/diagnose.mjs';
import { gradeCode } from '../code-grade.mjs';
import { verifyAttempts } from '../desk/account.mjs';
import { record as grade } from '../desk/report.mjs';

const pending = trial => trial.status === 'unmetered';
const required = item => item.workload !== 'code' && !item.inline;
const dense = rows => Array.isArray(rows) && Object.keys(rows).length === rows.length &&
  Object.keys(rows).every((key, i) => key === String(i));
const read = action => action.ok === true && ['read_file', 'search'].includes(action.tool) &&
  Number.isSafeInteger(action.bytes) && action.bytes > 0;
const saved = (item, trial) => item.workload === 'code' &&
  trial.tools.some(a => a.tool === 'write_file' && a.ok && a.bytes > 0);

function project(row, item, arm, scored) {
  if (!item || row.id !== item.id || Array.isArray(row)) throw new Error('Unexpected attempt order.');
  const { shownAt, consulted, publicPassed, ...trial } = row;
  if (!Object.hasOwn(row, 'shownAt') || shownAt !== null && (arm !== 'optimized' || item.workload !== 'code' ||
      !Number.isSafeInteger(shownAt) || shownAt < 2 || shownAt > trial.calls.length)) {
    throw new Error('Invalid hook exposure.');
  }
  if (pending(trial)) {
    const { id, calls, problem } = trial;
    const interrupted = { id, status: 'unmetered', calls };
    if (!categories.includes(problem) || !same(row, { ...interrupted, problem, shownAt })) {
      throw new Error('Invalid provider failure record.');
    }
    return interrupted;
  }
  if (!dense(trial.tools) || !Object.hasOwn(row, 'consulted') || typeof consulted !== 'boolean' ||
      consulted && (item.inline || !trial.tools.some(read))) throw new Error('Invalid source consultation.');
  if (shownAt !== null && (!consulted || !trial.tools.some(a => a.tool === 'read_file' && read(a)))) {
    throw new Error('Hook exposure requires a successful source read.');
  }
  if (Object.hasOwn(row, 'publicPassed') !== scored || scored && (saved(item, trial) ?
    typeof publicPassed !== 'boolean' || trial.grade && !publicPassed || trial.empty && publicPassed :
    publicPassed !== null)) throw new Error('Invalid public test result.');

  // The frozen grader credits any lookup. Only mask unrelated reads in its
  // private copy so the original tool history remains available for accounting.
  if (required(item) && !consulted) {
    trial.tools = trial.tools.map(a => read(a) && !Array.isArray(a) ? { ...a, bytes: 0 } : a);
  }
  return trial;
}

function prepare(study, blocks, scored) {
  if (!dense(blocks) || blocks.length !== study.blocks.length) throw new Error('Missing blocks.');
  const items = new Map(study.items.map(item => [item.id, item]));
  const clean = blocks.map((b, i) => {
    const { arm, schedule } = study.blocks[i];
    if (!['baseline', 'optimized'].includes(arm) || !dense(b.trials) || b.trials.length !== schedule.length) {
      throw new Error('Wrong setup or attempt count.');
    }
    return { ...b, trials: b.trials.map((t, j) => project(t, items.get(schedule[j].id), arm, scored)) };
  });
  return { items, clean };
}

export async function record(study, runs, panel) {
  const { items, clean } = prepare(study, runs, false);
  const blocks = study.blocks.map((b, i) => ({
    ...b, schedule: b.schedule.filter((_, j) => !pending(clean[i].trials[j])),
  }));
  const completed = clean.map(b => ({ ...b, trials: b.trials.filter(t => !pending(t)) }));
  const data = await grade({ ...study, blocks }, completed, panel);
  for (const [i, block] of data.blocks.entries()) {
    const graded = block.trials.values();
    block.trials = [];
    for (const t of runs[i].trials) {
      if (pending(t)) {
        block.trials.push(structuredClone(t));
        continue;
      }
      const item = items.get(t.id);
      const publicPassed = saved(item, t) ? await gradeCode(t.answer, item.publicTests) : null;
      block.trials.push({ ...graded.next().value, tools: structuredClone(t.tools),
        consulted: t.consulted, shownAt: t.shownAt, publicPassed });
    }
  }
  verify(study, data);
  return data;
}

function activity(total, item, trial) {
  if (!Object.hasOwn(total, 'initialInput')) {
    Object.assign(total, { initialInput: 0, consulted: 0, required: 0, missedSource: 0,
      shown: 0, publicPassed: 0, publicFailed: 0, shownPassed: 0, shownEdited: 0 });
  }
  const first = trial.calls[0];
  if (!first) total.initialInput = null;
  else if (total.initialInput !== null) total.initialInput += first.input + first.cacheRead + first.cacheWrite;
  if (trial.consulted) total.consulted++;
  if (trial.publicPassed === true) total.publicPassed++;
  if (trial.publicPassed === false) total.publicFailed++;
  if (trial.shownAt !== null) {
    total.shown++;
    if (trial.pass) total.shownPassed++;
    if (typeof trial.publicPassed === 'boolean') total.shownEdited++;
  }
  if (!required(item)) return;
  total.required++;
  if (trial.consulted) return;
  total.missedSource++;
  if (pending(trial)) return;

  // Count the actual reads even when they did not qualify for source credit.
  const reads = trial.tools.filter(read);
  if (!reads.length) return;
  total.modelReads++;
  total.noLookup--;
  for (const action of reads) total.bytes += action.bytes;
  if (!Number.isSafeInteger(total.bytes)) throw new Error('Tool bytes exceed the safe integer range.');
}

export function verify(study, data) {
  const { items, clean } = prepare(study, data.blocks, true);
  const report = verifyAttempts(study, { ...data, blocks: clean });
  for (const band of Object.values(report.results)) {
    for (const { agent, arm, repeat, trials } of data.blocks) {
      for (const trial of trials) {
        const item = items.get(trial.id);
        const group = band[agent][item.workload];
        activity(group[arm], item, trial);
        activity(group.byRepeat[repeat - 1][arm], item, trial);
      }
    }
    // Cost differences on controls or unexposed repeats cannot be credited
    // to the hook. Keep the measured costs and savings for inspection.
    for (const [agent, groups] of Object.entries(band)) {
      for (const [workload, group] of Object.entries(groups)) {
        const missing = group.byRepeat.filter(r => !r.optimized.shown);
        if (!missing.length) continue;
        report.qualifies[agent] = false;
        for (const row of [group, ...missing]) {
          row.meetsTarget = false;
          row.inconclusive = true;
          row.reasons.push(workload === 'code' ? 'No metered hook exposure in at least one repeat.' :
            'This control workload receives no hook.');
        }
      }
    }
  }
  return report;
}
