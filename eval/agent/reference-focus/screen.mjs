import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { deferGuide, inventory } from '../../../docs/defer/guide.mjs';
import { focusGuide } from '../../../profiles/reference-focus.mjs';
import { readText, sha256 } from '../../run.mjs';
import { gradeCode } from '../code-grade.mjs';

const load = name => readText(new URL(name, import.meta.url));
const languages = ['en', 'es', 'fr'];
const workloads = ['code', 'extraction', 'classification', 'writing'];
const reasons = ['mixed', 'global', 'data', 'restricted', 'unclear', 'unknown'];

export async function fixtures() {
  const raw = await load('plan.json');
  const plan = JSON.parse(raw);
  for (const [path, expected] of Object.entries(plan.sources)) {
    assert.equal(sha256(await load(path)), expected, path);
  }
  const source = await load('handbook.md');
  const tasks = JSON.parse(await load('tasks.json'));
  const controls = JSON.parse(await load('controls.json'));
  const approval = { sha256: plan.sources['handbook.md'], references: plan.references };
  assert.equal(inventory(source).length, 6);
  assert.equal(tasks.length, 12);
  assert.equal(controls.length, 36);
  assert.equal(new Set([...tasks, ...controls].map(t => t.request)).size, 48);
  for (const language of languages) {
    for (const workload of workloads) {
      const items = tasks.filter(t => t.language === language && t.workload === workload);
      assert.equal(items.length, 1);
      const [t] = items;
      assert.equal(t.id, workload + '-' + language);
      assert.ok(approval.references.some(r => r.number === t.section && t.request.includes(r.key)));
      if (workload === 'writing') assert.equal(t.rubric.length, 4);
      if (workload === 'extraction') assert.equal(Object.keys(t.expected).length, 3);
      if (workload === 'classification') assert.equal(typeof t.expected, 'string');
    }
    for (const reason of reasons) {
      assert.equal(controls.filter(t => t.language === language && t.reason === reason).length, 2);
    }
  }
  for (const { number } of approval.references) {
    assert.equal(new Set(tasks.filter(t => t.section === number).map(t => t.workload)).size, 2);
  }
  return { plan, planSha256: sha256(raw), source, approval, tasks, controls };
}

// Compute the required text independently of the selector. Only complete
// approved references may disappear. The shared rules stay in their position.
export function screen({ source, approval, tasks, controls }) {
  const numbers = approval.references.map(r => r.number);
  const { files } = deferGuide(source, numbers);
  const expected = new Map(numbers.map(n => {
    const text = numbers.reduce((s, j) => j === n ? s : s.replace(files['ape-ref-' + j + '.md'], ''), source);
    return [n, text];
  }));
  const check = (item, index) => {
    const text = focusGuide(source, item.request, structuredClone(approval));
    const actual = text === source ? null : [...expected].find(([, s]) => s === text)?.[0] ?? 'invalid';
    const target = item.section ?? null;
    return { id: item.id ?? 'control-' + (index + 1), language: item.language,
      group: item.workload ?? item.reason, target, actual, bytes: Buffer.byteLength(text) };
  };
  const items = tasks.map(check);
  const checks = controls.map(check);
  const coverage = Object.fromEntries(workloads.map(name =>
    [name, items.filter(t => t.group === name && t.actual === t.target).length]));
  const wrong = items.filter(t => t.actual !== null && t.actual !== t.target).length;
  const unwanted = checks.filter(t => t.actual !== null).length;
  const eligible = !wrong && !unwanted && Object.values(coverage).every(n => n >= 2);
  return { bytes: Buffer.byteLength(source), coverage, wrong, unwanted, eligible, items, checks };
}

export async function verifyRepairs(tasks) {
  const expand = list => list.map(([input, expected]) => ({ input, expected, preserveInput: true }));
  for (const task of tasks.filter(t => t.workload === 'code')) {
    assert.equal(task.publicTests.length, 2);
    assert.equal(task.tests.length, 8);
    const [bug, control] = expand(task.publicTests);
    assert.equal(await gradeCode(task.starter, [bug]), false);
    assert.equal(await gradeCode(task.starter, [control]), true);
    assert.equal(await gradeCode(task.reference, [bug, control, ...expand(task.tests)]), true);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const input = await fixtures();
  await verifyRepairs(input.tasks);
  const { items, checks, ...report } = screen(input);
  console.log(input.planSha256, '3 starter failures and reference repairs verified');
  console.table(items);
  console.table(checks.filter(t => t.actual !== null));
  console.log(report);
}
