import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { readText, sha256 } from '../../run.mjs';
import { choiceRequest } from '../../../profiles/choice-request.mjs';
import { singleLabel } from '../../../profiles/label-hook.mjs';

const source = file => readText(new URL(file, import.meta.url));
export async function screen() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  for (const [file, hash] of Object.entries(plan.sources)) assert.equal(sha256(await source(file)), hash, file);
  const classify = JSON.parse(await source('requests.json'));
  const other = JSON.parse(await source('controls.json'));
  const all = [...classify, ...other];
  assert.equal(classify.length, 24);
  assert.equal(other.length, 48);
  assert.equal(new Set(all.map(t => t.id)).size, 72);
  assert.equal(new Set(all.map(t => t.request)).size, 72);
  for (const { request, expected, labels } of classify) {
    assert.equal(labels.length, 3);
    assert.equal(new Set(labels).size, 3);
    assert.ok(labels.includes(expected));
    assert.ok(labels.every(label => typeof label === 'string' && request.includes(label)));
  }
  const rows = [];
  for (const language of ['en', 'es', 'fr']) {
    const requests = classify.filter(t => t.language === language);
    const controls = other.filter(t => t.language === language);
    assert.equal(requests.length, 8);
    assert.equal(controls.length, 16);
    for (const [selector, fn] of [['original', singleLabel], ['candidate', choiceRequest]]) {
      const matched = list => list.filter(t => fn(t.request)).map(t => t.id);
      rows.push({ language, selector, selected: matched(requests), mistakes: matched(controls) });
    }
  }
  const ready = rows.filter(r => r.selector === 'candidate')
    .every(r => r.selected.length >= plan.minimum && r.mistakes.length === 0);
  return { hash: sha256(raw), rows, ready };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { hash, rows, ready } = await screen();
  console.log(hash);
  for (const r of rows) console.log(r.language, r.selector, r.selected.length, 'of 8 and', r.mistakes.length, 'of 16 controls');
  console.log('Eligible for fresh model trial:', ready);
}
