// Post-study check only. Never changes delivery, the grade, or the price.
import { pathToFileURL } from 'node:url';
import { exactAnswer } from '../folders/content.mjs';
import { gradeCode } from '../code-grade.mjs';
import { protocol, readLedger } from './run.mjs';

export async function diagnose(study, ledger) {
  const totals = {};
  for (const { id, agent, arm, status, answer } of ledger) {
    const task = study.items.find(t => t.id === id);
    if (status !== 'complete' || !['extraction', 'code'].includes(task.workload)) continue;
    const row = totals[agent + '-' + arm] ??= { code: 0, codeWrapped: 0, codeWorking: 0,
      extraction: 0, jsonWrapped: 0, objects: 0, exact: 0, keys: 0, correctValues: 0, different: {} };
    const match = /^\x60{3}(js|javascript|json)?[ \t]*\r?\n([\s\S]+?)\r?\n\x60{3}$/i.exec(answer.trim());
    const tag = match?.[1]?.toLowerCase();
    if (task.workload === 'code') {
      row.code++;
      if (match && tag !== 'json') row.codeWrapped++;
      if (await gradeCode(answer, task.tests)) row.codeWorking++;
    } else {
      row.extraction++;
      const wrapped = match && (!tag || tag === 'json');
      if (wrapped) row.jsonWrapped++;
      const value = wrapped ? match[2] : answer;
      if (exactAnswer(task, value)) row.exact++;
      let parsed;
      try { parsed = JSON.parse(value); } catch { continue; }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue;
      row.objects++;
      // Descriptive only. Compare expected fields in parseable objects.
      // Only the official grader rejects duplicate and extra keys.
      for (const [key, expected] of Object.entries(task.expected)) {
        row.keys++;
        if (Object.hasOwn(parsed, key) && parsed[key] === expected) row.correctValues++;
        else row.different[key] = (row.different[key] ?? 0) + 1;
      }
    }
  }
  return totals;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const study = await protocol();
  console.log(JSON.stringify(await diagnose(study, await readLedger(study)), null, 2));
}
