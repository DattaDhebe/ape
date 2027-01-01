import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { answerState } from '../docs/state/answer.mjs';
import { primary, protocol } from '../eval/agent/state/panel.mjs';
import { release } from '../profiles/semantic-state.mjs';

const { tasks } = await protocol(primary);
const current = await release();
const cli = fileURLToPath(new URL('../ape-start.mjs', import.meta.url));
const ask = input => spawnSync(process.execPath, [cli, 'ask', '--state-answer'], {
  input, encoding: 'utf8', windowsHide: true, timeout: 30000,
});

test('offline answers reproduce the eight published references through the CLI', () => {
  assert.equal(tasks.length, 8);
  for (const [i, task] of tasks.entries()) {
    const eol = i % 2 ? '\r\n' : '\n';
    const format = text => text.replaceAll('\n', eol) + (i % 4 >= 2 ? eol : '');
    const p = ask(format(task.request));
    assert.equal(p.status, 0, task.id);
    assert.equal(p.stdout, format(task.reference), task.id);
    assert.match(p.stderr, /No model call/);
    for (const path of task.reference.split('\n')) assert.ok(!p.stderr.includes(path));
    assert.ok(!p.stderr.includes(task.instruction));
  }
});

// Distinct synthetic paths in non-alphabetic order. Earlier failures move
// between runs and recover. Construct the answer from known final positions.
const paths = Array.from({ length: 14 }, (_, i) => 'orbit/lab/sensor-' + (14 - i) + '.spec.ts');
function history(runs, failures) {
  return Array.from({ length: runs }, (_, r) => {
    const failed = r === runs - 1 ? failures : [1 + r % 12];
    return paths.map((path, i) => (failed.includes(i) ? 'FAIL ' : 'PASS ') + path);
  }).flat();
}

test('only final failures remain in source order across languages and line endings', () => {
  for (const { instruction } of tasks) {
    for (const [runs, failures] of [[10, [6]], [16, [0, 13]]]) {
      const rows = history(runs, failures);
      for (const eol of ['\n', '\r\n']) for (const end of ['', eol]) {
        const input = [instruction, '', ...rows].join(eol) + end;
        const { answer, state } = answerState(input, current);
        assert.equal(answer, failures.map(i => paths[i]).join(eol) + end);
        assert.equal(state.runs, runs);
        assert.deepEqual(state.latest, rows.slice(-paths.length));
      }
    }
  }
});

test('reject ambiguous questions and malformed histories without exposing the request', () => {
  const { instruction } = tasks[0];
  const request = rows => [instruction, '', ...rows].join('\n');
  const rows = history(12, [2]);
  const reordered = rows.slice();
  [reordered[43], reordered[44]] = [reordered[44], reordered[43]];
  const ambiguous = request(rows).replace(instruction, instruction + ' Also include earlier failures.');
  const partial = request(rows.slice(0, -1));
  const original = request(rows);
  for (const input of [
    ambiguous, partial, request(reordered), request(history(12, [])), request(history(12, [0, 6, 13])),
    original + '\n\n', original + '\r\n', original.replaceAll('\n', '\r\n') + '\n',
    original.replace('PASS ', 'SKIP '), original.replace(paths[0], paths[1]),
    original.replaceAll('orbit/', '../'), original.replace(instruction, 'Which tests failed?'),
  ]) {
    assert.equal(answerState(input, current), null);
  }
  for (const input of [ambiguous, partial]) {
    const p = ask(input);
    assert.ok(p.status > 0);
    assert.equal(p.stdout, '');
    assert.match(p.stderr, /No model call/);
    assert.doesNotMatch(p.stderr, /orbit|sensor-|earlier failures|Which test suites/);
  }
});
