// A retrospective diagnostic only. Never replace the frozen plain-reply
// scores. Re-grade the code inside exactly one optional wrapper in the
// isolated offline worker, keeping generated text out of the public file.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { protocol } from '../refresh/panel.mjs';
import { read } from '../refresh/run.mjs';
import { publicRows, validate } from '../refresh/report.mjs';
import { trackedAsk } from '../../../ask.mjs';
import { sourceLines } from '../../../profiles/markdown-notice.mjs';
import { gradeCode } from '../code-grade.mjs';
import { readText } from '../../run.mjs';

const path = new URL('origin.csv', import.meta.url);
const columns = ['agent', 'scenario', 'round', 'arm', 'id', 'reason'];
const line = r => columns.map(k => r[k]).join(',');
const header = columns.join(',') + ',plainOrFencedCodePassed,lineNote';
const source = async () => {
  const rows = await publicRows();
  await validate(rows);
  return rows.filter(r => r.workload === 'code');
};

async function rebuild() {
  const study = await protocol();
  const rows = await source();
  const csv = [header];
  for (const block of study.blocks) for (const { row, task } of await read(study, block)) {
    if (task.workload !== 'code') continue;
    const record = rows.shift();
    for (const k of columns.slice(0, 4)) assert.equal(record[k], block[k]);
    assert.equal(record.id, task.id);
    const plain = /^function\s+solve\s*\(/.test(row.answer.trim());
    const pass = await gradeCode(row.answer, task.tests);
    assert.equal(plain && pass, record.pass);
    assert.equal(plain ? pass ? 'pass' : 'tests' : 'format', record.reason);
    // Replay each reply as the first turn of a tracked session. Never
    // infer a rating from the note. Confirm that its line range is exact.
    const response = { text: row.answer, result: row, status: '' };
    let calls = 0;
    const ask = trackedAsk(async () => { calls++; return response; });
    const shown = await ask({ agent: block.agent, request: task.request });
    assert.ok(calls === 1 && shown.result === row && shown.text === row.answer);
    const span = sourceLines(task.request, row.answer);
    assert.equal(shown.status.includes('Code block ·'), !!span);
    if (span) {
      const body = row.answer.split(/\r?\n/).slice(span.first - 1, span.last).join('\n');
      assert.equal(await gradeCode(body, task.tests), pass);
    }
    csv.push(line(record) + ',' + pass + ',' + Boolean(span));
  }
  assert.equal(rows.length, 0);
  await writeFile(path, csv.join('\n') + '\n');
}

export async function origin() {
  const rows = await source();
  const lines = (await readText(path)).trimEnd().split('\n');
  assert.equal(lines.shift(), header);
  assert.equal(lines.length, rows.length);
  return rows.map((r, i) => {
    const [code, note] = lines[i].split(',').slice(-2).map(v => v === 'true');
    assert.equal(lines[i], line(r) + ',' + code + ',' + note);
    if (note) assert.equal(r.reason, 'format');
    if (r.reason !== 'format') assert.equal(code, r.pass);
    return { ...r, code, note };
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv[2] !== '--private-regrade') throw Error('Requires private refresh ledgers. Use --private-regrade.');
  await rebuild();
  console.log((await origin()).length, 'previous attempts reviewed');
}
