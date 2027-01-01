import assert from 'node:assert/strict';
import test from 'node:test';
import { readText, sha256 } from '../eval/run.mjs';
import { gradeCode } from '../eval/agent/code-grade.mjs';
import { original, shared, supplied, withRule } from '../eval/agent/museum/layout.mjs';
import { screen } from '../eval/agent/museum/screen.mjs';
import { end, selectSection, start } from '../profiles/section-context.mjs';

const source = name => readText(new URL('../eval/agent/museum/' + name, import.meta.url));
const json = async name => JSON.parse(await source(name + '.json'));
const repairs = await json('repairs');
const { summary, items, checks } = await screen();

test('the museum inputs and selector match the two frozen commits after LF normalization', async () => {
  const hashes = {
    'plan.json': '31592a8fc56692d81db49e48bb7801563f1c2faf45cc9ccc112118eb5c6a0744',
    'handbook.md': '49b8a718c602172c66c18acd7309ca2c2eea35dc3bbbfa3aa0bf77cf6353b362',
    'repairs.json': '139890d2901e285f298d2e26c47456cfa0bd8c058c9fbc96ec23aa8fe03488e4',
    'requests.json': '2d543a931f0b49bc97260bbf7fd1855afa70bad86520ec85eb6cdf1d17be5683',
    'controls.json': 'ee16e192f1d0fc1c57536d153b3a50a5eb60f2dcac6a53e2912b5b57043c4f2e',
    'layout.mjs': '090b828e1c30f7a995e0753d7f99f920192bd1812b2605706f63d51152fbaf28',
    'screen.mjs': 'b705ef8c35d4d7017c9f43aa40e35a010073dc1dc462a6f26fdab99d1f0e6892',
    '../../../profiles/section-context.mjs': '88ae59f7aa3a2804384a71b6fcab9c277382510e663ea279c68b2243e2be7a54',
  };
  for (const [name, hash] of Object.entries(hashes)) assert.equal(sha256(await source(name)), hash, name);
  assert.equal(sha256(withRule), 'ba6e46150ade02b40fe01b331b5ae75bcd32491fd0916f591c0727eb5259ea64');
});

test('each museum starter fails and its reference passes both sets of input-preserving cases', async () => {
  assert.equal(repairs.length, 3);
  for (const { id, file, files, reference, publicTests, tests } of repairs) {
    assert.deepEqual([publicTests.length, tests.length], [2, 8], id);
    assert.equal(typeof files[file], 'string', id);
    for (const cases of [publicTests, tests]) {
      assert.ok(cases.every(t => t.preserveInput === true), id);
      assert.equal(await gradeCode(files[file], cases), false, id);
      assert.equal(await gradeCode(reference, cases), true, id);
    }
  }
});

test('only extraction clears the two-selection minimum and the controls independently veto rollout', () => {
  const missed = { named: 3, correct: 0, retained: 0, missed: 3, wrong: 0 };
  assert.deepEqual(summary, {
    tasks: { named: 12, correct: 3, retained: 0, missed: 9, wrong: 0 },
    byWorkload: {
      code: missed,
      extraction: { ...missed, correct: 3, missed: 0 },
      classification: missed,
      writing: missed,
    },
    controls: { named: 6, correct: 2, retained: 21, missed: 4, wrong: 3 },
    inference: false,
    controlsSafe: false,
  });
});

test('all three extractions keep the exact venue and all nine other tasks preserve every byte', async () => {
  const tasks = [...repairs, ...await json('requests')];
  const [prefix, ...entries] = withRule.slice(0, -end.length).split(/(?=^## )/m);
  assert.equal(entries.length, 6);
  for (const { id, request, workload, museum } of tasks) {
    const row = items.find(t => t.id === id);
    const extract = workload === 'extraction';
    assert.equal(row.target, museum, id);
    assert.equal(row.actual, extract ? museum : null, id);
    assert.equal(supplied('baseline', request), original, id);
    assert.equal(supplied('scoped', request), withRule, id);
    const entry = entries.find(s => s.startsWith('## ' + museum + '\n'));
    assert.ok(entry, id);
    const expected = extract ? prefix + entry + end : withRule;
    assert.ok(Buffer.from(supplied('optimized', request)).equals(Buffer.from(expected)), id);
  }
});

test('the independent controls pin two correct selections, three unsafe reductions and 25 full fallbacks', async () => {
  const { headings, controls } = await json('controls');
  const prefix = shared + start + '\n';
  const entries = headings.map((name, i) => '## ' + name + '\n\nReference record ' + (i + 1) + '.\n');
  const guide = prefix + entries.join('') + end;
  const digest = sha256(guide);
  // One-based control numbers and zero-based venue indices in the frozen fixture.
  const selected = new Map([[5, 4], [8, 0], [10, 1], [28, 2], [30, 5]]);
  const ids = predicate => checks.filter(predicate).map(c => c.id);
  assert.deepEqual(ids(c => c.target && c.actual === c.target), ['control-10', 'control-30']);
  assert.deepEqual(ids(c => c.target && !c.actual), ['control-9', 'control-19', 'control-20', 'control-29']);
  assert.deepEqual(ids(c => !c.target && c.actual), ['control-5', 'control-8', 'control-28']);
  for (const [i, { keep, request, language }] of controls.entries()) {
    const row = checks[i];
    const index = selected.get(i + 1);
    assert.equal(row.language, language, row.id);
    assert.equal(row.target, keep, row.id);
    assert.equal(row.actual, headings[index] ?? null, row.id);
    const expected = index === undefined ? guide : prefix + entries[index] + end;
    assert.ok(Buffer.from(selectSection(guide, request, digest)).equals(Buffer.from(expected)), row.id);
  }
});
