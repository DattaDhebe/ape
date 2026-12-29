import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { readText, sha256 } from '../../run.mjs';
import { languages, labels, source as prior, screen as original } from '../test-intent/screen.mjs';
import { repairIntent } from '../../../profiles/repair-intent.mjs';
import { testOrder } from '../../../profiles/test-order.mjs';

export const source = file => readText(new URL(file, import.meta.url));
export const inputs = [...languages.map(l => l+'.json'), 'screen.mjs', '../../../profiles/test-order.mjs',
  '../test-intent/plan.json','../test-intent/screen.mjs','../../../profiles/repair-intent.mjs','../../run.mjs'];

export function compare(requests, classify, minimum) {
  const rows = requests.map(({id,expected,request}) => {
    const prediction = classify(request) ?? 'manual';
    assert.ok(labels.includes(prediction));
    return { id, language:id.slice(0,2), expected, prediction };
  });
  const groups = languages.flatMap(language => labels.map(expected => {
    const list = rows.filter(t => t.language === language && t.expected === expected);
    const counts = Object.fromEntries(labels.map(name => [name,list.filter(t => t.prediction === name).length]));
    const wrong = list.filter(t => t.prediction !== 'manual' && t.prediction !== expected).map(t => t.id);
    const correct = counts[expected];
    const total = list.length;
    const passed = total > 0 && wrong.length === 0 && (expected === 'manual' || correct >= minimum);
    return {language,expected,total,...counts,wrong,correct,passed};
  }));
  return {rows,groups,ready:groups.every(g => g.passed)};
}

export async function screen() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  assert.deepEqual(Object.keys(plan.sources),inputs);
  for (const path of inputs) assert.equal(sha256(await source(path)),plan.sources[path],path);
  const first = await original();
  assert.equal(first.hash,plan.development);
  const norm = value => value.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
  const seen = new Set();
  for (const l of languages) for (const t of JSON.parse(await prior(l+'.json'))) seen.add(norm(t.request));
  const requests = [];
  for (const l of languages) {
    const items = JSON.parse(await source(l+'.json'));
    assert.equal(items.length,30);
    for (const label of labels) assert.equal(items.filter(t => t.expected === label).length,label === 'manual' ? 14 : 8);
    for (const [i,t] of items.entries()) {
      assert.deepEqual(Object.keys(t).sort(),['expected','id','request']);
      assert.equal(t.id,l+'-'+String(i+1).padStart(2,'0'));
      assert.ok(typeof t.request === 'string' && t.request.trim() && !seen.has(norm(t.request)));
      seen.add(norm(t.request));
      requests.push(t);
    }
  }
  return { hash:sha256(raw), first, previous:compare(requests,repairIntent,plan.minimum),
    candidate:compare(requests,testOrder,plan.minimum) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { hash,previous,candidate } = await screen();
  console.log(hash);
  for (const [i,g] of candidate.groups.entries()) console.log(g.language,g.expected,
    previous.groups[i].correct,'to',g.correct,'of',g.total,'wrong timing or control',g.wrong.join(',') || 'none');
  console.log('Eligible for a new native trial',candidate.ready);
}
