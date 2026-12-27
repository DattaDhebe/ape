import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import api from '../../../docs/validated/intent.js';
import { readText, sha256 } from '../../run.mjs';
import { gradeCode } from '../code-grade.mjs';

const source = file => readText(new URL(file, import.meta.url));

export async function screen() {
  const raw = await source('screen.json');
  const plan = JSON.parse(raw);
  for (const [path, hash] of Object.entries(plan.sources)) {
    assert.equal(sha256(await source(path)), hash, 'Changed source ' + path);
  }
  const items = [...JSON.parse(await source('en.json')), ...JSON.parse(await source('global.json'))];
  const controls = JSON.parse(await source('controls.json'));
  const all = [...items, ...controls];
  assert.equal(items.length, 16);
  assert.equal(controls.length, 45);
  assert.equal(new Set(all.map(t => t.request)).size, 61);
  const matches = list => list.filter(t => api.intent(t.request)?.topic === t.workload && t.workload);
  const workloads = {};
  for (const workload of ['code','extraction','classification','writing']) {
    const list = items.filter(t => t.workload === workload);
    assert.equal(list.length, 4);
    assert.deepEqual(list.map(t => t.id).sort(), [1, 2, 3, 4].map(i => workload + '-0' + i));
    workloads[workload] = matches(list).length;
  }
  const languages = {};
  for (const language of ['en','es','fr']) {
    const tasks = items.filter(t => t.language === language);
    const negatives = controls.filter(t => t.language === language);
    assert.equal(tasks.length, language === 'en' ? 8 : 4);
    assert.equal(negatives.length, 15);
    languages[language] = { matched: matches(tasks).length,
      errors: negatives.filter(t => api.intent(t.request)).length };
  }
  const selected = matches(items).length;
  const wrong = items.filter(t => api.intent(t.request)).length - selected;
  const falseSelections = controls.filter(t => api.intent(t.request)).length;
  const eligible = !wrong && !falseSelections && selected >= 12 && Object.values(workloads).every(n => n >= 2);
  return { items, controls, report: { hash: sha256(raw), workloads, languages, selected, wrong, falseSelections, eligible } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { items, report } = await screen();
  for (const task of items.filter(t => t.workload === 'code')) {
    const at = task.request.lastIndexOf('\nfunction solve(');
    assert.ok(at >= 0 && task.tests.length === 8 && task.tests.every(t => t.preserveInput));
    assert.ok(await gradeCode(task.reference, task.tests));
    assert.ok(!await gradeCode(task.request.slice(at), task.tests));
  }
  console.log(report);
}
