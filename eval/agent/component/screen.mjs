import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { prepareGuide } from '../../../profiles/component.mjs';
import { deferGuide } from '../../../docs/defer/guide.mjs';
import { readText, sha256 } from '../../run.mjs';
import { verifyRepairs } from '../reference-focus/screen.mjs';

const load = name => readText(new URL(name, import.meta.url));
const workloads = ['code', 'extraction', 'classification', 'writing'];
const reasons = ['mixed', 'global', 'data', 'restricted', 'unclear', 'unknown'];

export async function fixtures() {
  const raw = await load('plan.json');
  const plan = JSON.parse(raw);
  for (const [path, digest] of Object.entries(plan.sources)) assert.equal(sha256(await load(path)), digest, path);
  const source = await load('handbook.md');
  const approval = { sha256: plan.sources['handbook.md'], references: plan.references };
  const tasks = JSON.parse(await load('tasks.json'));
  const controls = JSON.parse(await load('controls.json'));
  assert.equal(tasks.length, 12);
  assert.equal(controls.length, 36);
  const requests = [...tasks, ...controls].map(t => t.request);
  const previous = [];
  for (const name of ['tasks', 'controls']) {
    const rows = JSON.parse(await load('../reference-focus/' + name + '.json'));
    previous.push(...rows.map(t => sha256(t.request)));
  }
  assert.equal(new Set([...requests.map(sha256), ...previous]).size, 96);
  for (const language of ['en', 'es', 'fr']) {
    for (const workload of workloads) {
      const rows = tasks.filter(t => t.workload === workload && t.language === language);
      assert.equal(rows.length, 1);
      const [t] = rows;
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

// The verifier constructs the exact expected bytes for each section without
// access to the profile output. Any unrecognized transformation is a failure.
export function screen({ source, approval, tasks, controls }) {
  const apply = prepareGuide(source, approval);
  const numbers = approval.references.map(r => r.number);
  const { files } = deferGuide(source, numbers);
  const expected = new Map(numbers.map(n => [
    numbers.reduce((s, j) => j === n ? s : s.replace(files['ape-ref-' + j + '.md'], ''), source), n,
  ]));
  const check = (item, index) => {
    const text = apply(item.request);
    return { id: item.id ?? 'control-' + (index + 1), language: item.language,
      group: item.workload ?? item.reason, target: item.section ?? null,
      actual: text === source ? null : expected.get(text) ?? 'invalid', bytes: Buffer.byteLength(text) };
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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const input = await fixtures();
  await verifyRepairs(input.tasks);
  const { items, checks, ...report } = screen(input);
  console.log(input.planSha256, '3 starter failures and reference repairs verified');
  console.table(items);
  console.table(checks.filter(t => t.actual !== null));
  console.log(report);
}
