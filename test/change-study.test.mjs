import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { protocol } from '../eval/agent/changes/run.mjs';
import { approvedCases, fromSuite } from '../eval/agent/changes/cases.mjs';
import { inspect } from '../eval/agent/changes/report.mjs';
import { render } from '../eval/agent/suite/render.mjs';
import { caseNote } from '../profiles/check-changes.mjs';

test('the public case study compares every new project twice under both setups in each client', async () => {
  const { items, blocks } = await protocol();
  assert.equal(blocks.length, 8);
  for (const agent of ['claude', 'codex']) for (const repeat of [1, 2]) {
    const pair = blocks.filter(b => b.agent === agent && b.repeat === repeat);
    assert.equal(pair.length, 2);
    assert.notEqual(pair[0].arm, pair[1].arm);
    assert.deepEqual(pair[0].schedule, pair[1].schedule);
    assert.deepEqual(new Set(pair[0].schedule.map(t => t.request)), new Set(items.map(t => t.request)));
  }
});

const publicTests = [{ input: 3, expected: 4 }, { input: 0, expected: 0 }];
const item = { file: 'number.js', report: 'focus', publicTests };

test('two failing suites can be distinguished with no new test run or log excerpts', async () => {
  const start = await render('focus', 'function solve(x) { return x; }', publicTests);
  const changed = await render('focus', 'function solve(x) { return x + 1; }', publicTests);
  const before = fromSuite(start);
  const after = fromSuite(changed);
  assert.deepEqual(before.counts, after.counts);
  assert.equal(before.publicPasses, '01');
  assert.equal(after.publicPasses, '10');
  assert.throws(() => fromSuite({ ...start, baseline: start.baseline.replace('public case 1', 'public case 2') }));
  const note = caseNote(approvedCases(publicTests), before, after);
  assert.match(note, /case 2 passed before and now fails/);
  const manual = { tool: 'check', passes: 7, ok: false };
  const save = { tool: 'write_file', ok: true };
  const check = { ...manual, via: 'save', received: true, bytes: 100 + Buffer.byteLength(note), publicPasses: '10' };
  const trace = { tools: [manual, save, check] };
  const { trial, info } = inspect(item, trace);
  assert.deepEqual(info, { changed: 1, notes: 1, sameTotal: 1, noticed: 1, failedSave: 1, extraBytes: Buffer.byteLength(note) });
  assert.equal(trial.tools[2].bytes, 100);
  assert.equal(trace.tools[2].publicPasses, '10');
  assert.throws(() => inspect(item, { tools: [manual, save, { ...check, publicPasses: '11' }] }));
  assert.throws(() => inspect(item, { tools: [manual, save, { ...check, publicPasses: '01x' }] }));
  assert.throws(() => inspect(item, { tools: [{ ...manual, publicPasses: '01' }] }));
  assert.equal(inspect(item, { tools: [save, check] }).info.changed, 0);
  assert.equal(inspect(item, { tools: [manual, save, { ...check, received: false }] }).info.noticed, 0);
});

test('practice prints a new regression only once and still requires a fresh final check', () => {
  const file = fileURLToPath(new URL('../examples/repair-host.mjs', import.meta.url));
  const preview = flag => execFileSync(process.execPath, [file, flag], { encoding: 'utf8', windowsHide: true });
  const text = preview('--preview-changes');
  assert.equal(text.match(/Public case/g).length, 1);
  assert.match(text, /Public case 2 passed before and now fails \(data only\) \{"input":"repeats","expected":3\}/);
  assert.match(text, /Manual check\r?\n2 passed, 0 failed/);
  assert.doesNotMatch(preview('--preview-pair'), /Public case/);
});
