import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { readText, sha256 } from '../../run.mjs';
import { targetFor } from '../listing/policy.mjs';
import { validInventory } from '../../../profiles/approved-files.mjs';
import { selectDocument } from '../../../profiles/document.mjs';

export const source = file => readText(new URL(file, import.meta.url));
export const names = files => Object.keys(files).filter(path => /\.(?:md|txt)$/.test(path));
export const approvals = files => Object.fromEntries(names(files).map(name => [name, sha256(files[name])]));

export async function audit() {
  const plan = JSON.parse(await source('screen.json'));
  for (const [path, digest] of Object.entries(plan.sources)) assert.equal(sha256(await source(path)), digest, path);
  const tasks = JSON.parse(await source('tasks.json'));
  const controls = JSON.parse(await source('controls.json'));
  const repairs = JSON.parse(await source('repairs.json'));
  const languages = ['en', 'es', 'fr'];
  const workloads = ['extraction', 'classification', 'writing'];
  const byLanguage = { en: 0, es: 0, fr: 0 };
  const selected = { extraction: 0, classification: 0, writing: 0 };
  const rejected = { control: 0, repair: 0, inline: 0 };
  assert.equal(controls.length, 36);
  assert.equal(repairs.length, 6);
  assert.equal(tasks.length, 12);
  assert.equal(new Set([...tasks, ...controls, ...repairs].map(t => t.request)).size, 54);
  for (const lang of languages) {
    assert.equal(controls.filter(t => t.language === lang).length, 12);
    assert.equal(repairs.filter(t => t.language === lang).length, 2);
  }
  for (const row of controls) {
    assert.ok(validInventory(row.allowed));
    if (!selectDocument(row.request, row.allowed)) rejected.control++;
  }
  for (const item of repairs) {
    assert.ok(validInventory(names(item.files)));
    if (!selectDocument(item.request, names(item.files))) rejected.repair++;
  }
  let wrong = 0;
  for (const [i, t] of tasks.entries()) {
    const workload = workloads[Math.floor(i / 4)];
    assert.equal(t.workload, workload);
    assert.equal(t.id, 'doc-' + workload + '-0' + (i % 4 + 1));
    assert.equal(t.inline, i % 4 === 0);
    assert.equal(t.language, languages[t.inline ? Math.floor(i / 4) : i % 4 - 1]);
    const allowed = names(t.files);
    assert.equal(allowed.length, 4);
    assert.ok(validInventory(allowed));
    for (const text of Object.values(t.files)) assert.ok(text.trim() && Buffer.byteLength(text) <= 1536);
    const target = targetFor(t);
    assert.ok(t.inline ? !target : target && t.request.includes(target));
    const path = selectDocument(t.request, allowed);
    if (t.inline) {
      if (!path) rejected.inline++;
    } else if (path === target) {
      byLanguage[t.language]++;
      selected[workload]++;
    } else if (path) wrong++;
  }
  const total = Object.values(selected).reduce((n, x) => n + x, 0);
  const clean = !wrong && rejected.control === 36 && rejected.inline === 3 && rejected.repair === 6;
  const ready = clean && total >= 6 && [...Object.values(selected), ...Object.values(byLanguage)].every(n => n > 0);
  return { tasks, repairs, controls, report: { selected, byLanguage, total, rejected, wrong, clean, ready } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify((await audit()).report));
}
