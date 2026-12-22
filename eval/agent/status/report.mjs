import { isDeepStrictEqual as same } from 'node:util';
import { record as grade, verify as score } from '../suite/report.mjs';

function check(t, arm, notes) {
  const writes = t.tools.filter(a => a.tool === 'write_file' && a.ok).length;
  if (!Number.isSafeInteger(notes) || notes < 0 || notes > writes ||
      notes && (arm !== 'optimized' || t.calls.length < 2)) throw new Error('Unexpected reminder count.');
}

export async function record(study, runs, panel) {
  const clean = structuredClone(runs);
  const counts = clean.map(({ trials }, i) => trials.map(t => {
    if (t.status === 'unmetered') return null;
    const trailer = t.tools.pop();
    if (!trailer || !same(trailer, { notes: trailer.notes })) throw new Error('Invalid ledger trailer.');
    check(t, study.blocks[i].arm, trailer.notes);
    return trailer.notes;
  }));
  const data = await grade(study, clean, panel);
  for (const [i, block] of data.blocks.entries()) {
    for (const [j, t] of block.trials.entries()) t.notes = counts[i][j];
  }
  verify(study, data);
  return data;
}

export function verify(study, data) {
  const clean = structuredClone(data);
  for (const b of clean.blocks) {
    for (const t of b.trials) {
      if (t.status === 'unmetered') {
        if (t.notes !== null) throw new Error('Interrupted delivery has unknown exposure.');
      } else check(t, b.arm, t.notes);
      delete t.notes;
    }
  }
  const report = score(study, clean);
  for (const band of Object.values(report.results)) {
    for (const [agent, groups] of Object.entries(band)) {
      for (const [name, group] of Object.entries(groups)) {
        for (const row of [group, ...group.byRepeat]) {
          for (const arm of ['baseline', 'optimized']) {
            const trials = data.blocks.filter(b => b.agent === agent && b.arm === arm &&
              (row === group || row.repeat === b.repeat)).flatMap(b => b.trials)
              .filter(t => t.id.startsWith('suite-' + name + '-'));
            const writes = trials.flatMap(t => t.tools ?? []).filter(a => a.tool === 'write_file' && a.ok);
            Object.assign(row[arm], {
              initialInput: trials.some(t => !t.calls.length) ? null : trials.reduce((n, { calls: [c] }) =>
                n + c.input + c.cacheRead + c.cacheWrite, 0),
              writes: writes.length, notes: trials.reduce((n, t) => n + (t.notes ?? 0), 0),
              reminded: trials.filter(t => t.notes).length,
            });
          }
          if (name === 'code' && !row.optimized.notes) {
            row.meetsTarget = false;
            row.inconclusive = true;
            row.reasons.push('No save reminder delivered.');
          }
        }
        if (group.byRepeat.some(r => r.inconclusive)) group.inconclusive = true;
        if (group.inconclusive || group.byRepeat.some(r => !r.meetsTarget)) group.meetsTarget = false;
      }
      report.qualifies[agent] &&= Object.values(groups).every(g => g.meetsTarget);
    }
  }
  return report;
}
