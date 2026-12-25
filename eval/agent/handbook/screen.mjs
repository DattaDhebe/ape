import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { readText, sha256 } from '../../run.mjs';
import { requestedDocument } from '../../../profiles/handbook.mjs';

export const source = file => readText(new URL(file, import.meta.url));
const json = async file => JSON.parse(await source(file));
export const agents = ['codex', 'claude'];
const topics = ['extraction', 'classification', 'writing'];
const controls = ['deferred', 'ambiguous', 'writing-code', 'indirect', 'restricted', 'unrelated'];

export async function protocol() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  for (const [file, hash] of Object.entries(plan.sources)) {
    assert.equal(sha256(await source(file)), hash, 'Study input changed ' + file);
  }
  const documents = await json('documents.json');
  const names = Object.keys(documents);
  const positive = await json('positive.json'), negative = await json('negative.json');
  assert.equal(positive.length, 36);
  assert.equal(negative.length, 72);
  for (const key of topics) assert.equal(positive.filter(r => r.topic === key).length, 12);
  for (const key of controls) assert.equal(negative.filter(r => r.kind === key).length, 12);
  assert.ok(positive.every(r => names.includes(r.path) && r.request.includes(r.path)));
  assert.ok(negative.every(r => !Object.hasOwn(r, 'path')));
  const tasks = [...positive, ...negative].map((r, i) => ({
    id: i + 1, group: r.topic ?? r.kind, expected: r.path ?? null, request: r.request,
  }));
  assert.ok(tasks.every(t => typeof t.request === 'string' && t.request.trim()));
  assert.equal(new Set(tasks.map(t => t.request.trim().toLowerCase())).size, tasks.length);
  return { plan, digest: sha256(raw), documents, tasks };
}

export function screen({ documents, tasks }) {
  const inventory = Object.keys(documents);
  const rows = tasks.map(({ id, request, group, expected }) => {
    const selected = requestedDocument(request, inventory);
    return { id, group, expected, selected };
  });
  const by = groups => Object.fromEntries(groups.map(group => {
    const subset = rows.filter(r => r.group === group);
    return [group, {
      total: subset.length,
      correct: subset.filter(r => r.selected && r.selected === r.expected).length,
      wrong: subset.filter(r => r.selected && r.selected !== r.expected).length,
      unchanged: subset.filter(r => !r.selected).length,
    }];
  }));
  const positive = by(topics), negative = by(controls);
  const eligible = Object.values(positive).every(r => r.correct >= 6 && !r.wrong) &&
    Object.values(negative).every(r => !r.wrong);
  return { positive, negative, eligible, rows };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { rows, ...decision } = screen(await protocol());
  console.log(JSON.stringify(decision, null, 2));
  console.log('Wrong or unwanted selections', rows.filter(r => r.selected && r.selected !== r.expected).map(r => r.id));
}
