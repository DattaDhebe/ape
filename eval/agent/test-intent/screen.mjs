import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { readText, sha256 } from '../../run.mjs';
import { testTiming } from '../../../profiles/test-request.mjs';
import { repairIntent } from '../../../profiles/repair-intent.mjs';

export const source = path => readText(new URL(path, import.meta.url));
export const languages = ['en','es','fr'];
export const labels = ['both','after','manual'];
export const inputs = [
  ...languages.map(lang => lang+'.json'), 'screen.mjs', '../../../profiles/repair-intent.mjs',
  '../../../profiles/test-request.mjs', '../../run.mjs',
];

export function score(requests, minimum) {
  const rows = requests.map(({ id, expected, request }) => {
    const old = testTiming(request);
    const next = repairIntent(request);
    assert.ok([null,'before','now'].includes(old));
    assert.ok([null,'both','after'].includes(next));
    return { id, expected, language:id.slice(0,2), old, prediction:next ?? 'manual' };
  });
  const groups = [];
  for (const language of languages) for (const expected of labels) {
    const group = rows.filter(r => r.language === language && r.expected === expected);
    const count = label => group.filter(t => t.prediction === label).length;
    const wrong = group.filter(r => r.prediction !== 'manual' && r.prediction !== expected);
    groups.push({ language, expected, total:group.length, both:count('both'), after:count('after'),
      manual:count('manual'), legacyBefore:group.filter(r => r.old === 'before').length,
      legacyNow:group.filter(r => r.old === 'now').length,
      wrong:wrong.map(r => r.id), correct:count(expected),
      passed:!wrong.length && (expected === 'manual' || count(expected) >= minimum) });
  }
  return { rows, groups, ready:groups.every(g => g.passed) };
}

export async function screen() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  assert.deepEqual(Object.keys(plan.sources),inputs);
  for (const path of inputs) assert.equal(sha256(await source(path)),plan.sources[path],path);
  const all = [];
  for (const lang of languages) {
    const items = JSON.parse(await source(lang+'.json'));
    assert.equal(items.length,30);
    for (const [i,t] of items.entries()) {
      assert.deepEqual(Object.keys(t).sort(),['expected','id','request']);
      assert.equal(t.id,lang+'-'+String(i+1).padStart(2,'0'));
      assert.equal(t.expected, i < 8 ? 'both' : i < 16 ? 'after' : 'manual');
      assert.ok(typeof t.request === 'string' && t.request.trim());
      all.push(t);
    }
  }
  assert.equal(new Set(all.map(t => t.request.normalize('NFC').toLowerCase().trim())).size,90);
  return { hash:sha256(raw), ...score(all,plan.minimum) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { hash,groups,ready } = await screen();
  console.log(hash);
  for (const g of groups) console.log(g.language,g.expected,g.correct+'/'+g.total,
    'wrong activation',g.wrong.join(',') || 'none','old before/now',g.legacyBefore,g.legacyNow);
  console.log('Eligible for a separate native trial',ready);
}
