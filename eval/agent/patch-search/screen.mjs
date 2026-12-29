import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { readText, sha256 } from '../../run.mjs';
import { gradeCode } from '../code-grade.mjs';
import { compareEdges } from '../../../profiles/comparison.mjs';
import { findPatch, singleEdits } from '../../../integrations/patch-search/index.mjs';

export const source = name => readText(new URL(name, import.meta.url));
export const prior = ['after-edit', 'approved', 'documents', 'reading', 'suite-feedback', 'tool-guide', 'workbench-role'];
const fixture = ['alpha.json', 'beta.json', 'gamma.json'];
export const inputs = [...fixture, ...prior.map(d => '../' + d + '/repairs.json'),
  'DESIGN.md', 'screen.mjs', '../../../profiles/comparison.mjs', '../code-grade.mjs',
  '../../../integrations/patch-search/index.mjs', '../../../integrations/patch-search/vendor/acorn.mjs'];
const json = async name => JSON.parse(await source(name));

export async function study() {
  const hashes = await json('inputs.json');
  assert.deepEqual(Object.keys(hashes), inputs);
  for (const file of inputs) assert.equal(sha256(await source(file)), hashes[file], file);
  const fresh = (await Promise.all(fixture.map(json))).flat();
  const history = (await Promise.all(prior.map(async study =>
    (await json('../' + study + '/repairs.json')).map((t,i) => ({ ...t, id: study + '-' + (i+1) }))))).flat();
  assert.equal(fresh.length, 18);
  assert.equal(history.length, 42);
  const all = [...fresh, ...history];
  assert.equal(new Set(all.map(t => t.files[t.file])).size, all.length);
  assert.equal(new Set(all.map(t => t.request)).size, all.length);
  for (const [i,t] of all.entries()) {
    if (i < 18) {
      assert.equal(t.id, 'patch-' + String(i+1).padStart(2, '0'));
      assert.ok(t.request.includes(t.file));
      assert.equal(Object.keys(t.files).length, 4);
    }
    assert.equal(t.language, ['en','es','fr'][i%3]);
    assert.deepEqual([t.publicTests.length, t.extraTests.length, t.tests.length], [2,3,8]);
    const cases = [...t.publicTests, ...t.extraTests, ...t.tests];
    assert.ok(cases.every(c => c.preserveInput === true));
    assert.equal(new Set(cases.map(c => JSON.stringify(c.input))).size, 13);
  }
  return { fresh, history };
}

export async function checkCopy(text, focused, regression) {
  const cases = [...focused, ...regression];
  // This synthetic grader counts a failed execution or non-JSON result as
  // a failed case. Real hosts must report infrastructure failures separately.
  const pass = [];
  for (let i = 0; i < cases.length; i += 2) {
    pass.push(...await Promise.all(cases.slice(i,i+2).map(t => gradeCode(text, [t]))));
  }
  return [pass.slice(0,focused.length), pass.slice(focused.length)];
}

async function choose(text, focused, regression) {
  const original = await checkCopy(text, focused, regression);
  assert.deepEqual(original[0], [false, true]);
  assert.equal(original[1].filter(Boolean).length, 2);
  const old = await compareEdges({ approved: true, source: text,
    check: async copy => (await checkCopy(copy, focused, []))[0] });
  const edits = singleEdits(text);
  const simple = [];
  for (const { candidate } of edits) if (await gradeCode(candidate, focused)) simple.push(candidate);
  const tested = await findPatch({ approved: true, source: text, check: copy => checkCopy(copy, focused, regression) });
  assert.ok(!['incomplete', 'unstable', 'weak evidence'].includes(tested.reason));
  return { old, simple, tested, candidates: edits.length };
}

export async function screen(tasks) {
  const rows = [];
  for (const t of tasks) {
    const { old, simple, tested, candidates } = await choose(t.files[t.file], t.publicTests, t.extraTests);
    const cases = [...t.publicTests, ...t.extraTests, ...t.tests];
    assert.ok(await gradeCode(t.reference, cases), t.id);
    const score = candidate => candidate ? gradeCode(candidate, cases) : null;
    rows.push({ id: t.id, language: t.language, candidates, focusedMatches: simple.length,
      probes: tested.probes, reason: tested.reason, scanner: await score(old.candidate),
      focused: await score(simple.length === 1 ? simple[0] : null), both: await score(tested.edit?.candidate) });
  }
  return rows;
}

export function totals(rows, key) {
  const correct = rows.filter(r => r[key] === true).length;
  const wrong = rows.filter(r => r[key] === false).length;
  return { correct, wrong, declined: rows.length - correct - wrong };
}

export function ready(rows) {
  const { correct, wrong } = totals(rows, 'both');
  return rows.length === 18 && correct >= 3 && wrong === 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [action, group] = process.argv.slice(2);
  assert.ok(['record','replay'].includes(action) && ['fresh','history'].includes(group));
  const target = new URL(group + '-screen.json', import.meta.url);
  const rows = await screen((await study())[group]);
  if (action === 'record') {
    await writeFile(target, JSON.stringify(rows, null, 2) + '\n', { flag: 'wx' });
  } else assert.deepEqual(rows, JSON.parse(await readFile(target, 'utf8')));
  for (const key of ['scanner', 'focused', 'both']) console.log(group, key, totals(rows, key));
  if (group === 'fresh') console.log('Pilot eligible', ready(rows));
}
