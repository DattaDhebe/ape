import { compactRole } from '../../../profiles/compact.mjs';
import { record as grade, verify as validate } from '../precheck/report.mjs';
import { checkedAfterSave } from '../snippet/report.mjs';
import { verifyAttempts } from '../desk/account.mjs';

const code = id => /^compact-code-0[1-8]$/.test(id);
export const requested = id => code(id) && Number(id.at(-1)) % 2 === 1;
const saved = a => a.tool === 'write_file' && a.ok;
const read = a => ['read_file', 'search'].includes(a.tool) && a.ok && a.bytes > 0;

function project(study, blocks, scored) {
  return blocks.map((b, i) => ({ ...b, trials: b.trials.map((t, j) => {
    const { schedule, arm } = study.blocks[i];
    const choice = compactRole(schedule[j].request, arm === 'optimized');
    if (t.topic !== (t.calls.length && choice ? choice.topic : null) || t.shownAt !== null) {
      throw new Error('Unexpected native role or read reminder.');
    }
    const { topic, ...plain } = t;
    if (t.status === 'unmetered') return plain;
    plain.tools = t.tools.map(a => {
      if (a.tool !== 'write_file') return a;
      const { partial, ...basic } = a;
      if (typeof partial !== 'boolean' || a.ok && a.bytes !== 6) throw new Error('Invalid write result.');
      return basic;
    });
    if (scored && code(t.id)) {
      if (typeof t.executable !== 'boolean' || t.executable && (t.empty || t.publicPassed !== true) ||
          t.grade !== (t.executable && (!requested(t.id) || checkedAfterSave(t.tools)))) {
        throw new Error('Invalid verification or executable grade.');
      }
      delete plain.executable;
    }
    return plain;
  }) }));
}

export async function record(study, runs, panel) {
  const data = await grade(study, project(study, runs, false), panel);
  for (const [i, block] of data.blocks.entries()) {
    for (const [j, t] of block.trials.entries()) {
      const original = runs[i].trials[j];
      t.topic = original.topic;
      if (t.status === 'unmetered') continue;
      t.tools = structuredClone(original.tools);
      if (code(t.id)) {
        t.executable = t.grade;
        if (requested(t.id) && !checkedAfterSave(t.tools)) t.grade = t.pass = false;
      }
    }
  }
  verify(study, data);
  return data;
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
  const blocks = project(study, data.blocks, true);
  // Enforce exact source consultation and the frozen public evidence schema.
  // A lookup in a different file cannot satisfy a source-dependent request.
  validate(study, { ...data, blocks });
  const items = new Map(study.items.map(t => [t.id, t]));
  const needsFile = t => !code(t.id) && !items.get(t.id).inline;
  const plain = blocks.map(b => ({ ...b, trials: b.trials.map(({ shownAt, consulted, publicPassed, problem, ...t }) => {
    if (t.tools && !consulted && needsFile(t)) t.tools = t.tools.map(a => read(a) ? { ...a, bytes: 0 } : a);
    return t;
  }) }));
  const report = verifyAttempts(study, { ...data, blocks: plain });
  report.selection = study.selection;
  for (const band of Object.values(report.results)) {
    for (const [agent, groups] of Object.entries(band)) {
      for (const [name, group] of Object.entries(groups)) {
        const trials = data.blocks.filter(b => b.agent === agent).flatMap(({ arm, repeat, trials }) =>
          trials.filter(t => items.get(t.id).workload === name).map(t => ({ ...t, arm, repeat })));
        const key = t => t.repeat + '/' + t.id;
        const base = new Set(trials.filter(t => t.arm === 'baseline' && t.pass).map(key));
        for (const row of [group, ...group.byRepeat]) {
          for (const arm of ['baseline', 'optimized']) {
            const rows = trials.filter(t => t.arm === arm && (row === group || row.repeat === t.repeat));
            const known = rows.filter(t => t.status !== 'unmetered');
            const actions = known.flatMap(t => t.tools);
            Object.assign(row[arm], {
              shown: count(rows, t => t.topic), wrong: count(rows, t => t.topic && t.topic !== name),
              required: count(rows, needsFile), consulted: count(rows, t => t.consulted),
              missedSource: count(rows, t => needsFile(t) && !t.consulted),
              gained: count(rows, t => t.pass && !base.has(key(t))), lost: count(rows, t => !t.pass && base.has(key(t))),
              publicPassed: count(rows, t => t.publicPassed === true), publicFailed: count(rows, t => t.publicPassed === false),
              // Restore counts for actual reads even when they earned no credit.
              modelReads: count(known, t => t.tools.some(read)),
              noLookup: count(known, t => needsFile(t) && !t.tools.some(read)),
              bytes: actions.reduce((n, a) => n + a.bytes, 0),
              edits: activity(rows),
            });
          }
          const reject = reason => { row.meetsTarget = false; row.reasons.push(reason); };
          if (!row.optimized.shown) {
            reject('No metered role change.');
            row.inconclusive = true;
          }
          if (row.optimized.wrong) reject('Guide selected for a different workload.');
          if (name === 'code') {
            for (const slice of ['asked', 'implicit', 'named', 'unnamed']) {
              if (row.optimized.edits[slice].first < row.baseline.edits[slice].first) reject('Fewer passes on ' + slice + ' repairs.');
            }
            if (row.optimized.edits.executable < row.baseline.edits.executable) reject('Fewer working repairs.');
          }
        }
        if (group.byRepeat.some(r => r.inconclusive)) group.inconclusive = true;
        if (group.inconclusive || group.byRepeat.some(r => !r.meetsTarget)) group.meetsTarget = false;
        if (!group.meetsTarget || !study.selection.eligible) report.qualifies[agent] = false;
      }
    }
  }
  return report;
}
