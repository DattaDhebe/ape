// Post-study diagnostics only. Never alter the primary grade or run code
// outside the original restricted executable grader. Use local data only.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { gradeCode } from '../code-grade.mjs';
import { protocol, published, readLedger } from './run.mjs';

export async function diagnose(study, ledger, evidence) {
  assert.equal(ledger.length, evidence.rows.length);
  const counts = {};
  for (const [i, row] of ledger.entries()) {
    const item = study.items.find(t => t.id === row.id);
    if (item.workload !== 'code') continue;
    const result = evidence.rows[i];
    for (const field of ['agent', 'arm', 'id', 'repeat', 'status']) assert.equal(row[field], result[field]);
    const text = row.answer.trim();
    const bare = /^function\s+solve\s*\(/.test(text);
    const fence = /^\x60{3}(?:js|javascript)?[ \t]*\r?\n[\s\S]+?\r?\n\x60{3}$/i.test(text);
    const tests = item.tests.map(t => ({ ...t, preserveInput: true }));
    const passes = await gradeCode(text, tests);
    assert.equal(bare && passes, result.success);
    const stats = counts[item.id] ??= {
      attempts: 0, bare: 0, fenced: 0, other: 0, afterFenceAllowance: 0,
      returnedValuesOnly: 0, someCases: 0, casesPassed: Array(tests.length).fill(0),
    };
    stats.attempts++;
    stats[bare ? 'bare' : fence ? 'fenced' : 'other']++;
    if (passes) stats.afterFenceAllowance++;
    if (await gradeCode(text, tests.map(t => ({ ...t, preserveInput: false })))) stats.returnedValuesOnly++;
    let any = false;
    for (const [j, example] of tests.entries()) {
      if (await gradeCode(text, [example])) {
        stats.casesPassed[j]++;
        any = true;
      }
    }
    if (any) stats.someCases++;
  }
  return counts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = await protocol();
  const counts = await diagnose(study, await readLedger(study), await published(study));
  console.log(JSON.stringify(counts, null, 2));
}
