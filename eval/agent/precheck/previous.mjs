// Post-study diagnostic on the preceding map publication. Only the original
// local collector can regrade private source text. No answers are exported.
import { isDeepStrictEqual as same } from 'node:util';
import { pathToFileURL } from 'node:url';
import { gradeCode } from '../code-grade.mjs';
import { collected } from '../map/finish.mjs';
import { frozen } from '../map/evidence.mjs';
import { source } from '../map/run.mjs';
import { verify } from '../map/report.mjs';

export async function previous({ regrade = false } = {}) {
  const study = await frozen();
  const data = JSON.parse(await source('evidence.json'));
  verify(study, data);
  const repairs = new Map(study.items.filter(t => t.workload === 'code').map(t => [t.id, t]));
  const rows = [];
  for (const [index, { agent, arm, trials }] of data.blocks.entries()) {
    const raw = regrade && await collected(study, study.blocks[index]);
    let row = rows.find(t => t.agent === agent && t.arm === arm);
    if (!row) {
      row = { agent, arm, attempts: 0, stopped: 0, source: 0, saved: 0, checked: 0, passed: 0 };
      if (regrade) Object.assign(row, { publicPass: 0, publicFail: 0 });
      rows.push(row);
    }
    for (const [j, t] of trials.entries()) {
      const item = repairs.get(t.id);
      if (!item) continue;
      row.attempts++;
      if (t.status === 'unmetered') {
        row.stopped++;
        continue;
      }
      if (t.consulted) row.source++;
      if (t.tools.some(a => a.tool === 'check')) row.checked++;
      if (t.pass) row.passed++;
      if (!t.tools.some(a => a.tool === 'write_file' && a.ok)) continue;
      row.saved++;
      if (!regrade) continue;
      const trial = raw.trials[j];
      if (trial.id !== t.id || trial.status !== t.status ||
          !same(trial.tools, t.tools) || !same(trial.calls, t.calls) ||
          await gradeCode(trial.answer, [...item.publicTests, ...item.tests]) !== t.grade) {
        throw new Error('Private edit does not reproduce the published record.');
      }
      const passed = await gradeCode(trial.answer, item.publicTests);
      if (!passed && t.grade) throw new Error('Inconsistent public recheck.');
      row[passed ? 'publicPass' : 'publicFail']++;
    }
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!['verify', 'regrade'].includes(process.argv[2])) throw new Error('Use verify or regrade.');
  for (const row of await previous({ regrade: process.argv[2] === 'regrade' })) console.log(JSON.stringify(row));
}
