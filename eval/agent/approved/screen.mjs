import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { readText, sha256 } from '../../run.mjs';
import { targetFor } from '../listing/policy.mjs';
import { validInventory } from '../../../profiles/approved-files.mjs';
import { selectDocument } from '../../../profiles/document.mjs';
import { requestedDocument } from '../../../profiles/approved-request.mjs';
import { gradeCode } from '../code-grade.mjs';

export const source = file => readText(new URL(file, import.meta.url));
export const names = files => Object.keys(files).filter(p => /\.(md|txt)$/.test(p));
export const pins = files => Object.fromEntries(names(files).map(p => [p, sha256(files[p])]));

const languages = ['en', 'es', 'fr'];
const workloads = ['extraction', 'classification', 'writing'];
const groups = { document: 9, inline: 3, repair: 6, control: 36 };

export async function inventory() {
  const plan = JSON.parse(await source('screen.json'));
  for (const [path, hash] of Object.entries(plan.sources)) assert.equal(sha256(await source(path)), hash, path);
  const tasks = JSON.parse(await source('tasks.json'));
  const repairs = JSON.parse(await source('repairs.json'));
  const controls = JSON.parse(await source('controls.json'));
  assert.equal(controls.length, 36);
  assert.equal(tasks.length, 12);
  assert.equal(repairs.length, 6);
  assert.equal(new Set([...tasks, ...repairs, ...controls].map(t => t.request)).size, 54);
  const cases = [];
  for (const c of controls) cases.push({ ...c, group: 'control' });
  for (const [i, t] of tasks.entries()) {
    assert.equal(t.workload, workloads[Math.floor(i / 4)]);
    assert.equal(t.id, 'doc-' + t.workload + '-0' + (i % 4 + 1));
    assert.equal(t.inline, i % 4 === 0);
    assert.equal(t.language, languages[t.inline ? Math.floor(i / 4) : i % 4 - 1]);
    const allowed = names(t.files), expected = targetFor(t);
    assert.equal(allowed.length, 4);
    assert.ok(t.inline ? !expected : expected && t.request.includes(expected));
    for (const text of Object.values(t.files)) assert.ok(text.trim() && Buffer.byteLength(text) <= 1536);
    if (t.workload === 'writing') assert.equal(t.rubric.length, 4);
    else assert.ok(t.expected);
    cases.push({ ...t, allowed, expectedPath: expected, group: t.inline ? 'inline' : 'document' });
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
  for (const c of cases) {
    assert.ok(validInventory(c.allowed));
    assert.ok(languages.includes(c.language));
  }
  for (const lang of languages) for (const [group, n] of Object.entries(groups)) {
    assert.equal(cases.filter(c => c.group === group && c.language === lang).length, n / 3);
  }
  return { tasks, repairs, cases };
}

export async function checkRepairs(repairs) {
  assert.equal(repairs.length, 6);
  for (const item of repairs) {
    const original = item.files[item.file];
    const visible = [...item.publicTests, ...item.extraTests];
    const passed = [];
    for (const test of visible) passed.push(await gradeCode(original, [test]));
    assert.deepEqual(passed.slice(0, 2), [false, true]);
    assert.equal(passed.slice(2).filter(Boolean).length, 2);
    assert.ok(await gradeCode(item.reference, [...visible, ...item.tests]));
  }
}

// Give all selectors the exact same request and approved names. No file
// content, language, grade or expected answer enters a selection decision.
export function screen(cases, decide) {
  const byLanguage = { en: 0, es: 0, fr: 0 };
  const byWorkload = { extraction: 0, classification: 0, writing: 0 };
  const extras = { control: 0, repair: 0, inline: 0 };
  let right = 0, wrong = 0, missed = 0;
  for (const c of cases) {
    const path = decide(c.request, [...c.allowed]);
    if (c.group !== 'document') {
      if (path !== null) extras[c.group]++;
    } else if (path === null) missed++;
    else if (path !== c.expectedPath) wrong++;
    else {
      right++;
      byLanguage[c.language]++;
      byWorkload[c.workload]++;
    }
  }
  const ready = cases.length === 54 && right + wrong + missed === 9 && right >= 6 &&
    wrong === 0 && Object.values(extras).every(n => n === 0) &&
    [...Object.values(byLanguage), ...Object.values(byWorkload)].every(n => n > 0);
  return { right, wrong, missed, byLanguage, byWorkload, extras, ready };
}

export async function audit() {
  const { cases } = await inventory();
  return {
    literal: screen(cases, (request, names) => {
      const paths = names.filter(path => request.includes(path));
      return paths.length === 1 ? paths[0] : null;
    }),
    previous: screen(cases, selectDocument),
    candidate: screen(cases, requestedDocument),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { repairs } = await inventory();
  await checkRepairs(repairs);
  console.log('Six reproducible defects, 78 reference cases, 54 distinct requests.');
  if (process.argv[2] !== 'inventory') console.log(JSON.stringify(await audit(), null, 2));
}
