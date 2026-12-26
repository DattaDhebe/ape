import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { readText, sha256 } from '../../run.mjs';
import { compareEdges } from '../../../profiles/comparison.mjs';
import { gradeCode } from '../code-grade.mjs';

const prior = 'boundary changes contextual contract early example folders grounded initial inline integrated listing paired preview readback recovery rows signal status suite two-checks volume'.split(' ');
export const read = name => readText(new URL(name, import.meta.url));

// No reference, hidden tests, prompt or filename enters the trial.
export function suggest(source, publicTests) {
  assert.equal(publicTests.length, 2);
  return compareEdges({ approved: true, source,
    check: copy => Promise.all(publicTests.map(t => gradeCode(copy, [t]))) });
}

async function measure(tasks) {
  const outcomes = [];
  for (const t of tasks) {
    const source = t.files?.[t.file] ?? t.original;
    assert.equal(typeof source, 'string');
    const { probes, candidate, hint } = await suggest(source, t.publicTests);
    assert.equal(!!candidate, !!hint);
    // Only the independently chosen winner can ever see the grading set.
    const hidden = t.tests ?? t.hiddenTests;
    assert.equal(hidden.length, 8);
    const correct = candidate ? await gradeCode(candidate, [...t.publicTests, ...hidden]) : null;
    outcomes.push({ probes, correct });
  }
  const count = correct => outcomes.filter(row => row.correct === correct).length;
  return { tasks: tasks.length, eligible: outcomes.filter(r => r.probes > 0).length,
    probes: outcomes.reduce((sum, r) => sum + r.probes, 0),
    correct: count(true), wrong: count(false), declined: count(null) };
}

export async function screen() {
  const repairs = JSON.parse(await read('repairs.json'));
  const controls = JSON.parse(await read('controls.json'));
  assert.equal(repairs.length, 6);
  assert.equal(controls.length, 6);
  assert.ok(controls.every(t => !t.file && !t.publicTests));
  const fresh = await measure(repairs);
  return { fresh, ready: fresh.correct >= 2 && !fresh.wrong };
}

export async function history() {
  const rows = [];
  for (const study of prior) {
    const tasks = JSON.parse(await read('../' + study + '/repairs.json'));
    rows.push({ study, ...await measure(tasks) });
  }
  const pooled = Object.fromEntries(Object.keys(rows[0]).slice(1).map(k =>
    [k, rows.reduce((n, r) => n + r[k], 0)]));
  assert.equal(pooled.tasks, 128);
  return { pooled, rows };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const name of ['../../../profiles/comparison.mjs', 'screen.mjs', 'repairs.json', 'controls.json']) {
    console.log(sha256(await read(name)), name);
  }
  console.log(await screen());
  if (process.argv[2] === 'history') console.log(JSON.stringify(await history()));
}
