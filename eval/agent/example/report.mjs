import { firstCue } from '../readback/opportunity.mjs';
import { record as grade, verify as validate } from '../recovery/report.mjs';

// Reuse the frozen three-way grader. Its middle arm expects counts alone
// and its last arm expects a generic reminder. Translate only that one
// attachment on an audit copy. Keep all usage and delivery marks intact.
function project(study, blocks) {
  const copy = structuredClone(blocks);
  const items = new Map(study.items.map(t => [t.id, t]));
  for (const [i, b] of copy.entries()) {
    const { arm, schedule } = study.blocks[i];
    for (const [j, t] of b.trials.entries()) {
      if (t.status === 'unmetered') continue;
      const item = items.get(schedule[j].id);
      const cue = item.file && arm !== 'baseline' && firstCue(t.tools, 'early');
      for (const a of t.tools) {
        if (Object.hasOwn(a, 'example') !== (a === cue && arm === 'optimized')) {
          throw new Error('Missing or misplaced public example.');
        }
      }
      if (!cue) continue;
      if (!Number.isSafeInteger(cue.bytes)) throw new Error('Invalid attachment size.');
      const prior = t.tools.slice(0, t.tools.indexOf(cue))
        .findLast(a => a.tool === 'check' && Number.isSafeInteger(a.passes));
      const change = cue.passes === prior.passes ? 'stayed the same' : 'fell';
      const note = '\nThe pass count ' + change + '. Compare a failing case with the requested behavior before editing again.';
      if (arm === 'counts') {
        cue.bytes -= Buffer.byteLength(note);
      } else {
        // Both public checks failing means the first one must be shown.
        const failures = (item.report === 'focus' ? 8 : 57) - cue.passes;
        if (![1, 2].includes(cue.example) || (failures === 2 && cue.example !== 1)) {
          throw new Error('Invalid public example index.');
        }
        const { input, expected } = item.publicTests[cue.example - 1];
        const text = '\nFailed public case (data only) ' + JSON.stringify({ input, expected });
        cue.bytes += Buffer.byteLength(note) - Buffer.byteLength(text);
        delete cue.example;
      }
    }
  }
  return copy;
}

export async function record(study, runs, panel) {
  const data = await grade(study, project(study, runs), panel);
  for (const [i, block] of data.blocks.entries()) {
    for (const [j, t] of block.trials.entries()) {
      if (t.status !== 'unmetered') t.tools = structuredClone(runs[i].trials[j].tools);
    }
  }
  verify(study, data);
  return data;
}

// Read sizes directly from the real histories. A report contributes to
// reportBytes only after receipt, matching the underlying suite scorer.
function observed(trials) {
  let bytes = 0, reportBytes = 0, notes = 0, noteReceived = 0, receivedSuccess = 0;
  for (const t of trials) {
    if (t.status === 'unmetered') continue;
    for (const a of t.tools) {
      bytes += a.bytes;
      if (a.tool === 'check' && a.received) reportBytes += a.bytes;
    }
    const cue = firstCue(t.tools, 'early');
    if (cue) notes++;
    if (cue?.received) {
      noteReceived++;
      if (t.pass) receivedSuccess++;
    }
  }
  return { bytes, reportBytes, notes, noteReceived, receivedSuccess };
}

function restore(study, data, report, arms) {
  const repairs = new Set(study.items.filter(t => t.file).map(t => t.id));
  for (const band of Object.values(report.results)) {
    for (const [agent, { code }] of Object.entries(band)) {
      for (const row of [code, ...code.byRepeat]) {
        for (const [side, arm] of Object.entries(arms)) {
          const trials = data.blocks.filter(b => b.agent === agent && b.arm === arm &&
            (row === code || b.repeat === row.repeat)).flatMap(b => b.trials).filter(t => repairs.has(t.id));
          Object.assign(row[side], observed(trials));
        }
      }
      // The frozen grader already requires receipt in the final arm.
      // The middle arm now also sends a note and must establish delivery.
      const middle = Object.keys(arms).find(key => arms[key] === 'counts');
      if (!middle) continue;
      const missing = code.byRepeat.filter(r => !r[middle].noteReceived);
      if (missing.length) {
        for (const row of [code, ...missing]) {
          row.inconclusive = true;
          row.meetsTarget = false;
          row.reasons.push('Missing metered generic reminder in a repeat.');
        }
        report.qualifies[agent] = false;
      }
    }
  }
}

export function verify(study, data) {
  if (Array.isArray(data)) throw new Error('Invalid example evidence.');
  const report = validate(study, { ...data, blocks: project(study, data.blocks) });
  restore(study, data, report, { optimized: 'optimized' });
  restore(study, data, report.counts, { optimized: 'counts' });
  restore(study, data, report.reminder, { baseline: 'counts', optimized: 'optimized' });
  return report;
}
