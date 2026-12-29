import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { readText, sha256 } from '../../run.mjs';
import { validInventory } from '../../../profiles/approved-files.mjs';
import { wholeRead } from '../../../profiles/whole-read.mjs';
import { answerSource } from '../../../profiles/reading.mjs';
import { names, checkRepairs, screen } from '../approved/screen.mjs';
import { targetFor } from '../listing/policy.mjs';

export const source = file => readText(new URL(file, import.meta.url));
const languages = ['en', 'es', 'fr'];
const groups = ['extraction', 'classification', 'writing'];

export async function inventory() {
  const plan = JSON.parse(await source('screen.json'));
  for (const [path, hash] of Object.entries(plan.sources)) assert.equal(sha256(await source(path)), hash, path);
  const [tasks, controls, repairs] = await Promise.all(['tasks', 'controls', 'repairs'].map(async stem =>
    JSON.parse(await source(stem + '.json'))));
  const cases = controls.map(c => ({ ...c, group: 'control' }));
  assert.deepEqual([tasks.length, controls.length, repairs.length], [12, 36, 6]);
  for (const [i, item] of tasks.entries()) {
    const t = i % 4, workload = groups[Math.floor(i / 4)];
    assert.equal(item.id, 'doc-' + workload + '-0' + (t + 1));
    assert.equal(item.workload, workload);
    assert.equal(item.inline, t === 0);
    assert.equal(item.language, languages[t ? t - 1 : Math.floor(i / 4)]);
    if (workload === 'writing') assert.equal(item.rubric.length, 4);
    else assert.ok(item.expected);
    const expectedPath = targetFor(item), allowed = names(item.files);
    assert.equal(allowed.length, 4);
    assert.ok(t ? expectedPath && item.request.includes(expectedPath) : !expectedPath);
    for (const text of Object.values(item.files)) assert.ok(text.trim() && Buffer.byteLength(text) <= 1536);
    cases.push({ ...item, expectedPath, allowed, group: t ? 'document' : 'inline' });
  }
  for (const [i, item] of repairs.entries()) {
    assert.equal(item.id, 'suite-code-0' + (i + 1));
    assert.equal(item.workload, 'code');
    assert.ok(item.file && item.files[item.file] && item.request.includes(item.file));
    assert.equal(names(item.files).length, 3);
    assert.deepEqual([item.publicTests.length, item.extraTests.length, item.tests.length], [2, 3, 8]);
    const tests = [...item.publicTests, ...item.extraTests, ...item.tests];
    assert.ok(tests.every(c => c.preserveInput === true));
    assert.equal(new Set(tests.map(c => JSON.stringify(c.input))).size, 13);
    cases.push({ ...item, group: 'repair', allowed: names(item.files) });
  }
  for (const item of cases) {
    assert.ok(validInventory(item.allowed));
    assert.ok(languages.includes(item.language));
  }
  for (const lang of languages) {
    assert.equal(controls.filter(t => t.language === lang).length, 12);
    assert.equal(repairs.filter(t => t.language === lang).length, 2);
  }
  const prompts = new Set(cases.map(t => t.request));
  assert.equal(prompts.size, 54);
  for (const suite of ['approved', 'documents', 'tool-guide', 'reading']) {
    for (const name of suite === 'tool-guide' ? ['repairs', 'tasks'] : ['repairs', 'tasks', 'controls']) {
      for (const item of JSON.parse(await source('../' + suite + '/' + name + '.json'))) {
        assert.ok(!prompts.has(item.request), 'Reused task');
      }
    }
  }
  return { repairs, tasks, cases };
}

export async function audit() {
  const { cases } = await inventory();
  return {
    previous: screen(cases, answerSource),
    candidate: screen(cases, wholeRead),
    selections: cases.map((c,i) => ({ id:c.id ?? 'control-' + (i+1), group:c.group,
      language:c.language, expected:c.expectedPath ?? null,
      previous:answerSource(c.request, [...c.allowed]), candidate:wholeRead(c.request, [...c.allowed]) })),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { repairs } = await inventory();
  await checkRepairs(repairs);
  console.log('Six reproducible defects, 78 reference cases, 54 distinct requests.');
  if (process.argv[2] !== 'inventory') {
    const { previous, candidate } = await audit();
    console.log({ previous, candidate });
  }
}
