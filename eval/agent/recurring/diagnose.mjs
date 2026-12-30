import { pathToFileURL } from 'node:url';
import { oneObject } from '../../../profiles/installed-json.mjs';
import { readBlock } from './run.mjs';
import { agents, arms } from './protocol.mjs';
import { published } from './report.mjs';

// Post-study diagnostic only. No output edits, recovery or new pass decisions.
// Literal containment says nothing about which label the answer recommended.
export async function diagnose() {
  const { study, data } = await published();
  const totals = [];
  for (const agent of agents) for (const arm of arms) {
    const counts = { agent, arm, invalidJSON: 0, wrongObject: 0, extraText: 0, absent: 0 };
    for (const [i, b] of study.blocks.entries()) {
      if (b.agent !== agent || b.arm !== arm) continue;
      const { trials } = await readBlock(study, b);
      for (const [j, task] of b.schedule.entries()) {
        const row = data.blocks[i].trials[j];
        const { answer } = trials[j];
        if (row.first) continue;
        if (task.workload === 'extraction') counts[oneObject(answer) ? 'wrongObject' : 'invalidJSON']++;
        if (task.workload === 'classification') counts[answer.includes(task.expected) ? 'extraText' : 'absent']++;
      }
    }
    totals.push(counts);
  }
  return totals;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.table(await diagnose());
