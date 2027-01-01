import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { readText, sha256 } from '../../run.mjs';
import { start, end, selectSection } from '../../../profiles/section-context.mjs';
import { headings, handbook, paths, folder, withRule, shared } from './layout.mjs';
import { rule } from '../workspace/client.mjs';

const source = name => readText(new URL(name, import.meta.url));
const json = async name => JSON.parse(await source(name + '.json'));
const languages = ['en', 'es', 'fr'];
const workloads = ['code', 'extraction', 'classification', 'writing'];

// Score the result by exact reconstruction using line offsets, independently
// of the selector. Do not pass language, task, answer or location to it.
function check(guide, titles, request, target, approved) {
  const after = guide.indexOf(end);
  const offsets = titles.map(n => guide.indexOf('## ' + n + '\n'));
  const first = offsets[0];
  assert.ok(first > 0 && offsets.every((p, i) => p < after && (!i || p > offsets[i - 1])));
  const candidates = titles.map((_, i) =>
    guide.slice(0, first) + guide.slice(offsets[i], offsets[i + 1] ?? after) + guide.slice(after));
  const result = selectSection(guide, request, approved);
  const actual = result === guide ? null : titles[candidates.indexOf(result)] ?? 'invalid';
  return { target, actual, inputBytes: Buffer.byteLength(guide), resultBytes: Buffer.byteLength(result) };
}

export async function screen() {
  const tasks = [...await json('repairs'), ...await json('requests')];
  const controls = await json('controls');
  const plan = await json('plan');
  assert.equal(new Set(headings).size, 6);
  assert.equal(new Set(paths).size, 6);
  assert.deepEqual(withRule, rule + '\n\n' + shared + start + '\n' + handbook + end);
  assert.equal(new Set(controls.headings).size, 6);
  assert.equal(tasks.length, 12);
  assert.equal(controls.controls.length, 30);
  assert.equal(new Set([...tasks, ...controls.controls].map(t => t.request)).size, 42);
  assert.deepEqual(tasks.map(t => t.id).sort(), [...plan.order].sort());
  for (const title of headings) assert.equal(tasks.filter(t => t.museum === title).length, 2);
  for (const lang of languages) {
    const c = controls.controls.filter(t => t.language === lang);
    assert.equal(c.length, 10);
    assert.equal(c.filter(t => t.keep === null).length, 8);
    assert.deepEqual(tasks.filter(t => t.language === lang).map(t => t.workload).sort(), [...workloads].sort());
  }
  const approved = sha256(withRule);
  const items = tasks.map(t => {
    assert.ok(headings.includes(t.museum) && (t.cwd === '' || paths.includes(t.cwd)));
    const location = t.cwd === '' ? 'root' : t.cwd === folder(t.museum) ? 'local' : 'cross';
    if (t.workload === 'extraction') {
      const segment = handbook.split('## ' + t.museum + '\n')[1].split('\n## ')[0];
      assert.ok(segment.includes(t.expected));
    }
    return { id: t.id, language: t.language, workload: t.workload, location,
      ...check(withRule, headings, t.request, t.museum, approved) };
  });
  for (const w of workloads) {
    assert.equal(new Set(items.filter(i => i.workload === w).map(i => i.location)).size, 3);
  }
  const names = controls.headings;
  const probe = shared + start + '\n' + names.map((n, i) =>
    '## ' + n + '\n\nReference record ' + (i + 1) + '.\n').join('') + end;
  const ctrlDigest = sha256(probe);
  const checks = controls.controls.map(({ language, request, keep }, i) => {
    assert.ok(keep === null || names.includes(keep));
    return { id: 'control-' + (i + 1), language, ...check(probe, names, request, keep, ctrlDigest) };
  });
  const count = rows => ({
    named: rows.filter(t => t.target).length,
    correct: rows.filter(t => t.actual && t.target === t.actual).length,
    retained: rows.filter(t => !t.target && !t.actual).length,
    missed: rows.filter(t => t.target && !t.actual).length,
    wrong: rows.filter(t => t.actual && t.actual !== t.target).length,
  });
  const byWorkload = Object.fromEntries(workloads.map(w => [w, count(items.filter(t => t.workload === w))]));
  const inference = !count(items).wrong && workloads.every(w => byWorkload[w].correct >= 2);
  const summary = { tasks: count(items), byWorkload, controls: count(checks), inference,
    controlsSafe: count(checks).wrong === 0 };
  return { summary, items, checks };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify((await screen()).summary, null, 2));
}
