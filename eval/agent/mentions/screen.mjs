import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { readText, sha256 } from '../../run.mjs';
import { mention } from '../../../profiles/mentions.mjs';
import { requestedDocument } from '../../../profiles/handbook.mjs';

export const source = file => readText(new URL(file, import.meta.url));
const json = async file => JSON.parse(await source(file));
export const clients = ['codex', 'claude'];
const topics = ['extraction', 'classification', 'writing'];
const controls = ['deferred', 'ambiguous', 'writing-code', 'indirect', 'restricted', 'unrelated'];

export async function protocol() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  for (const [file, hash] of Object.entries(plan.sources)) {
    assert.equal(sha256(await source(file)), hash, 'Study input changed ' + file);
  }
  const documents = await json('documents.json'), names = Object.keys(documents);
  assert.deepEqual(names, ['operations/loans.md', 'archive/intake.txt', 'visits.md']);
  const positive = await json('positive.json'), negative = await json('negative.json');
  assert.equal(positive.length, 36);
  assert.equal(negative.length, 72);
  for (const topic of topics) for (const path of names) {
    assert.equal(positive.filter(r => r.topic === topic && r.path === path).length, 4);
  }
  assert.ok(positive.every(r => r.request.split(r.path).length === 2));
  for (const kind of controls) {
    const rows = negative.filter(r => r.kind === kind);
    assert.equal(rows.length, 12);
    assert.ok(rows.filter(r => names.some(name => r.request.includes(name))).length >= 10);
  }
  assert.ok(negative.every(r => Object.keys(r).sort().join() === 'kind,request'));
  const tasks = [...positive, ...negative].map((r, i) => ({
    id: i + 1, group: r.topic ?? r.kind, expected: r.path ?? null, request: r.request,
  }));
  assert.ok(tasks.every(r => typeof r.request === 'string' && r.request.trim()));
  assert.equal(new Set(tasks.map(t => t.request.trim().toLowerCase())).size, tasks.length);
  return { plan, digest: sha256(raw), documents, tasks };
}

export function compare({ documents, tasks }) {
  const inventory = Object.keys(documents);
  const rows = tasks.map(({ id, request, group, expected }) => {
    const prior = requestedDocument(request, inventory);
    const next = mention(request, inventory);
    return { id, group, expected, prior, next };
  });
  function tally(key) {
    const groups = Object.fromEntries([...topics, ...controls].map(group => {
      const subset = rows.filter(r => r.group === group);
      return [group, {
        correct: subset.filter(r => r[key] && r[key] === r.expected).length,
        wrong: subset.filter(r => r[key] && r[key] !== r.expected).length,
        unchanged: subset.filter(r => !r[key]).length,
      }];
    }));
    const errors = rows.filter(r => r[key] && r[key] !== r.expected).map(r => r.id);
    const missed = rows.filter(r => r.expected && !r[key]).map(r => r.id);
    return { groups, errors, missed, eligible: !errors.length && topics.every(t => groups[t].correct >= 6) };
  }
  return { prior: tally('prior'), next: tally('next'), rows };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { prior, next } = compare(await protocol());
  console.table(Object.entries(prior.groups).map(([task, before]) => ({
    task, before: before.correct, after: next.groups[task].correct,
    earlierErrors: before.wrong, errors: next.groups[task].wrong,
  })));
  console.log('Old selector qualified', prior.eligible, 'new selector qualified', next.eligible);
  console.log('Incorrect or unwanted selections', next.errors, 'missed requests', next.missed);
}
