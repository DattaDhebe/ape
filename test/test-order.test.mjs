import assert from 'node:assert/strict';
import test from 'node:test';
import * as intent from '../eval/agent/test-intent/screen.mjs';
import * as order from '../eval/agent/test-order/screen.mjs';
import { repairIntent } from '../profiles/repair-intent.mjs';
import { testOrder } from '../profiles/test-order.mjs';

const languages = ['en', 'es', 'fr'];
const labels = ['both', 'after', 'manual'];

async function loadCases(source) {
  const files = await Promise.all(languages.map(language => source(language + '.json')));
  return files.flatMap(file => JSON.parse(file));
}

// Each language has three expected rows and three prediction columns, both
// in the order "both", "after", "manual". A missed request and a swapped
// timing have different consequences even when the correct count is equal.
function checkScreen(result, cases, classify, matrix, wrong) {
  assert.equal(result.ready, false);
  assert.equal(result.rows.length, 90);
  assert.deepEqual(result.rows.map(({ id, expected, prediction }) => [id, expected, prediction]),
    cases.map(t => [t.id, t.expected, classify(t.request) ?? 'manual']));
  assert.deepEqual(result.groups.map(g => [g.language, g.expected, g.both, g.after, g.manual]),
    languages.flatMap(lang => labels.map((label, i) => [lang, label, ...matrix[lang][i]])));
  assert.deepEqual(result.groups.flatMap(g => g.wrong), wrong);
  for (const g of result.groups) {
    assert.equal(g.total, g.expected === 'manual' ? 14 : 8);
    assert.equal(g.correct, g[g.expected]);
    assert.equal(g.passed, g.wrong.length === 0 && g.correct >= 6);
  }
}

test('the original screen reproduces the frozen results and separates legacy timings', async () => {
  const first = await intent.screen();
  assert.equal(first.hash, '07f578ec15aa562d344e76991382aae1fc7361b013e7d91a0ef3b9478e63bb37');
  checkScreen(first, await loadCases(intent.source), repairIntent, {
    en: [[3, 0, 5], [0, 4, 4], [0, 0, 14]],
    es: [[3, 0, 5], [0, 7, 1], [1, 0, 13]],
    fr: [[5, 0, 3], [0, 1, 7], [1, 0, 13]],
  }, ['es-28', 'fr-28']);
  assert.ok(first.rows.every(r => r.old === null));
  assert.ok(first.groups.every(g => g.legacyBefore === 0 && g.legacyNow === 0));
});

test('the second screen reproduces the first independently and compares both rules on fresh cases', async () => {
  const { hash, first, previous, candidate } = await order.screen();
  assert.equal(hash, 'eefe45a0866755c04ba922c9fbc66a95525915c21887c24bbbf350530d1a97e8');
  assert.deepEqual(first, await intent.screen());
  const cases = await loadCases(order.source);
  checkScreen(previous, cases, repairIntent, {
    en: [[3, 0, 5], [0, 3, 5], [0, 1, 13]],
    es: [[1, 0, 7], [0, 2, 6], [0, 0, 14]],
    fr: [[1, 0, 7], [0, 2, 6], [0, 0, 14]],
  }, ['en-04']);
  checkScreen(candidate, cases, testOrder, {
    en: [[4, 0, 4], [0, 6, 2], [0, 0, 14]],
    es: [[1, 0, 7], [0, 5, 3], [0, 0, 14]],
    fr: [[1, 0, 7], [0, 3, 5], [0, 0, 14]],
  }, []);
});

test('requests are disjoint across screens and the new rule declines every prior false activation', async () => {
  const original = await loadCases(intent.source);
  const fresh = await loadCases(order.source);
  const all = [...original, ...fresh];
  const normalized = all.map(t => t.request.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim());
  assert.equal(new Set(normalized).size, 180);
  const controls = all.filter(t => t.expected === 'manual' && repairIntent(t.request) !== null);
  assert.equal(controls.length, 3);
  for (const item of controls) assert.equal(testOrder(item.request), null, item.id);
});

test('eligibility requires six per timing and language, no swaps and no activations on controls', async () => {
  const cases = await loadCases(order.source);
  // Supply controlled predictions for the scorer, without changing the cases.
  const answers = new Map(cases.map(t => [t.request, t.expected === 'manual' ? null : t.expected]));
  const score = (items = cases) => order.compare(items, request => answers.get(request), 6);
  const group = cases.filter(t => t.id.startsWith('fr-') && t.expected === 'both');
  const control = cases.find(t => t.expected === 'manual');
  answers.set(group[0].request, null);
  answers.set(group[1].request, null);
  assert.equal(score().ready, true);
  answers.set(group[2].request, null);
  assert.equal(score().ready, false);
  answers.set(group[2].request, 'both');
  answers.set(group[0].request, 'after');
  const swapped = score();
  assert.equal(swapped.ready, false);
  assert.deepEqual(swapped.groups.flatMap(g => g.wrong), [group[0].id]);
  answers.set(group[0].request, null);
  answers.set(control.request, 'both');
  assert.equal(score().ready, false);
  answers.set(control.request, null);
  assert.equal(score().ready, true);
  assert.equal(score(cases.filter(t => t.expected !== 'manual')).ready, false);
  assert.equal(score([]).ready, false);
  assert.equal(intent.score([], 6).ready, false);
  answers.set(control.request, 'before');
  assert.throws(() => score(), assert.AssertionError);
});
