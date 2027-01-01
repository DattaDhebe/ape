import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { readText } from '../../run.mjs';
import { headings, handbook, paths, folder, original, shared, supplied } from './layout.mjs';

const json = async name => JSON.parse(await readText(new URL(name + '.json', import.meta.url)));
const languages = ['en', 'es', 'fr'];
const workloads = ['code', 'extraction', 'classification', 'writing'];

// Infer the selected name independently by comparing the exact delivered
// guide with each permitted byte slice. No grading information goes to APE.
const segments = headings.map((title, i) => {
  const first = handbook.indexOf('## ' + title + '\n');
  const last = i + 1 === headings.length ? handbook.length : handbook.indexOf('## ' + headings[i + 1] + '\n');
  assert.ok(first >= 0 && last > first);
  return handbook.slice(first, last);
});
assert.equal(segments.join(''), handbook);
const allowed = segments.map(segment => shared + segment);

function check(request, target) {
  const result = supplied('optimized', request);
  const actual = result === original ? null : headings[allowed.indexOf(result)] ?? 'invalid';
  return { target, actual, bytes: Buffer.byteLength(result) };
}

export async function screen() {
  const tasks = [...await json('repairs'), ...await json('requests')];
  const controls = await json('controls');
  const plan = await json('plan');
  assert.equal(new Set(headings).size, 6);
  assert.equal(new Set(paths).size, 6);
  assert.equal(tasks.length, 21);
  assert.equal(controls.length, 36);
  assert.equal(new Set([...tasks, ...controls].map(t => t.request)).size, 57);
  assert.deepEqual(tasks.map(t => t.id).sort(), [...plan.order].sort());
  for (const title of headings) assert.equal(tasks.filter(t => t.club === title && t.workload === 'extraction').length, 2);
  for (const lang of languages) {
    assert.equal(controls.filter(t => t.language === lang).length, 12);
    assert.deepEqual(tasks.filter(t => t.language === lang).map(t => t.workload).sort(), [...workloads, 'extraction', 'extraction', 'extraction'].sort());
  }
  const items = tasks.map(t => {
    assert.ok(headings.includes(t.club) && (t.cwd === '' || paths.includes(t.cwd)));
    const location = t.cwd === '' ? 'root' : t.cwd === folder(t.club) ? 'local' : 'cross';
    if (t.workload === 'extraction') assert.ok(segments[headings.indexOf(t.club)].includes(t.expected));
    return { id: t.id, language: t.language, workload: t.workload, location, ...check(t.request, t.workload === 'extraction' ? t.club : null) };
  });
  for (const w of workloads) for (const location of ['root', 'local', 'cross']) {
    assert.equal(items.filter(i => i.workload === w && i.location === location).length, w === 'extraction' ? 4 : 1);
  }
  const checks = controls.map(({ language, request }, i) =>
    ({ id: 'control-' + (i + 1), language, ...check(request, null) }));
  const count = rows => ({
    correct: rows.filter(t => t.actual && t.target === t.actual).length,
    unchanged: rows.filter(t => !t.actual).length,
    wrong: rows.filter(t => t.actual && t.actual !== t.target).length,
  });
  const byWorkload = Object.fromEntries(workloads.map(w => [w, count(items.filter(t => t.workload === w))]));
  const summary = { bytes: Buffer.byteLength(original), tasks: count(items), byWorkload, controls: count(checks),
    inference: count(items).correct > 0 && !count(items).wrong, controlsSafe: !count(checks).wrong };
  return { summary, items, checks };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify((await screen()).summary, null, 2));
}
