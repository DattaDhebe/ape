import { caseNote } from '../../../profiles/check-changes.mjs';
import { approvedCases } from './cases.mjs';
import { record as grade, verify as validate } from '../two-checks/account.mjs';

function result(total, bits) {
  const failed = bits.split('0').length - 1;
  return { publicPasses: bits, counts: { total, failed, passed: total - failed, skipped: 0, cancelled: 0, todo: 0 } };
}

// Reproduce the emitted text before passing the underlying counts to
// the existing verifier. Never remove a charge or synthesize a receipt.
export function inspect(item, trial) {
  let prior, saved = false;
  const info = { notes: 0, noticed: 0, changed: 0, sameTotal: 0, extraBytes: 0, failedSave: 0 };
  if (trial.status === 'unmetered') return { trial, info };
  const total = item.report === 'focus' ? 8 : 57;
  const tools = trial.tools.map(a => {
    if (a.tool === 'write_file' && a.ok) saved = true;
    if (!Object.hasOwn(a, 'via')) {
      if (Object.hasOwn(a, 'publicPasses')) throw new Error('Unexpected public case results.');
      if (item.file && !saved && a.tool === 'check' && Object.hasOwn(a, 'passes')) {
        if (a.passes !== total - 1 || a.ok) throw new Error('Starting test mismatch.');
        prior = result(total, '01');
      }
      return a;
    }
    const { publicPasses, ...copy } = a;
    if (!item.file || typeof publicPasses !== 'string' || !/^[01]{2}$/.test(publicPasses)) {
      throw new Error('Invalid public case results.');
    }
    const current = result(total, publicPasses);
    if (a.passes !== current.counts.passed) throw new Error('Contradictory public case totals.');
    if (a.via === 'read') {
      if (publicPasses !== '01') throw new Error('Wrong starting cases.');
      prior = current;
    } else if (a.via === 'save' && !a.ok) {
      info.failedSave++;
      if (prior && publicPasses[1] === '0') {
        info.changed++;
        if (publicPasses === '10') info.sameTotal++;
      }
      const note = caseNote(approvedCases(item.publicTests), prior, current);
      if (note) {
        info.notes++;
        if (a.received) info.noticed++;
        info.extraBytes = Buffer.byteLength(note);
        if (!Number.isSafeInteger(copy.bytes)) throw new Error('Invalid case report size.');
        copy.bytes -= info.extraBytes;
      }
    }
    return copy;
  });
  return { trial: { ...trial, tools }, info };
}

function project(study, blocks) {
  const items = new Map(study.items.map(item => [item.id, item]));
  return blocks.map(b => ({ ...b, trials: b.trials.map(t => inspect(items.get(t.id), t).trial) }));
}

export async function record(study, runs, panel) {
  const data = await grade(study, project(study, runs), panel);
  for (const [i, b] of data.blocks.entries()) {
    for (const [j, t] of b.trials.entries()) {
      if (t.status !== 'unmetered') t.tools = structuredClone(runs[i].trials[j].tools);
    }
  }
  verify(study, data);
  return data;
}

export function verify(study, data) {
  const report = validate(study, { ...data, blocks: project(study, data.blocks) });
  const code = new Map(study.items.filter(t => t.file).map(t => [t.id, t]));
  for (const agent of Object.keys(report.qualifies)) {
    for (const band of Object.values(report.results)) {
      const group = band[agent].code;
      for (const row of [group, ...group.byRepeat]) {
        for (const arm of ['baseline', 'optimized']) {
          const actions = data.blocks.filter(b => b.agent === agent && b.arm === arm &&
            (row === group || b.repeat === row.repeat)).flatMap(b => b.trials).filter(t => code.has(t.id));
          const entry = row[arm];
          for (const t of actions) {
            const { info } = inspect(code.get(t.id), t);
            for (const [key, n] of Object.entries(info)) entry[key] = (entry[key] ?? 0) + n;
          }
          entry.bytes += entry.extraBytes;
        }
      }
      const absent = group.byRepeat.filter(row => !row.optimized.noticed);
      if (absent.length) {
        for (const row of [group, ...absent]) {
          row.inconclusive = true;
          row.meetsTarget = false;
          row.reasons.push('No receipt for a failed public case in a repeat.');
        }
        report.qualifies[agent] = false;
      }
    }
  }
  return report;
}
