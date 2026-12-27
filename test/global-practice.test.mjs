import assert from 'node:assert/strict';
import test from 'node:test';
import { compareRound, fixture, practice } from '../eval/global/run.mjs';

test('starter translations retain native scripts, routing exceptions and unambiguous extraction keys', async () => {
  const { groups, fixture: hash } = await fixture();
  assert.match(hash, /^[a-f0-9]{64}$/);
  const scripts = { en: /\p{Script=Latin}/u, es: /[áéíóúñ¿]/iu, hi: /\p{Script=Devanagari}/u, ja: /\p{Script=Hiragana}/u };
  for (const [language, script] of Object.entries(scripts)) {
    for (const task of ['classification', 'extraction']) {
      const group = groups.find(g => g.language === language && g.task === task);
      assert.ok(group, language + '/' + task);
      assert.match(group.cases.map(c => c.input).join(' '), script);
      assert.doesNotMatch(JSON.stringify(group), /\uFFFD/);
      const answers = new Map(group.cases.map(c => [c.id, c.expected]));
      if (task === 'classification') {
        assert.equal(answers.get('duplicate'), 'billing');
        assert.equal(answers.get('parcel'), 'shipping');
        assert.equal(answers.get('colour'), 'other');
      } else {
        assert.equal(answers.get('repeat'), 'ORD-3710');
        assert.equal(answers.get('multiple'), 'NONE');
        assert.equal(answers.get('missing'), 'NONE');
      }
    }
  }
});

const example = {
  language: 'fr-CA', task: 'ticket', baseline: 'Classez le billet reçu.', candidate: 'Classez.',
  cases: [
    { id: 'first', input: 'Café', expected: 'label-a' },
    { id: 'second', input: 'Cafe\u0301', expected: 'label-b' },
  ],
};
const parse = groups => practice(JSON.stringify(groups));

test('practice rejects missing instructions, ambiguous keys and duplicate groups', () => {
  const [one, two] = example.cases;
  for (const change of [
    { language: 'fr CA' }, { task: 'two tasks' }, { baseline: ' ' },
    { candidate: ' ' + example.baseline }, { cases: [] }, { cases: [one, one] },
    { cases: [{ ...two, input: '' }] }, { cases: [{ ...one, id: '../id' }] },
    { cases: [{ ...one, expected: '  ' }] }, { cases: [{ ...one, expected: { key: 'value' } }] },
  ]) assert.throws(() => parse([{ ...example, ...change }]));
  assert.throws(() => parse([]));
  assert.throws(() => parse([example, { ...example, language: 'fr-ca' }]), /Duplicate group/);
});

test('translation keys must match the original case IDs, answers and order within the same task', () => {
  const [one, two] = example.cases;
  const translated = { ...example, language: 'pl', baseline: 'Oceń zgłoszenie.', candidate: 'Oceń.' };
  assert.doesNotThrow(() => parse([example, translated, { ...translated, task: 'new-task', cases: [two] }]));
  for (const cases of [[one], [two, one], [{ ...one, id: 'new' }, two], [one, { ...two, expected: one.expected }]]) {
    assert.throws(() => parse([example, { ...translated, cases }]), /Match case IDs/);
  }
});

test('the second round reverses cases and prompts while retaining both scores and omitting raw replies', async () => {
  const { groups } = parse([example, {
    ...example, language: 'ja', baseline: '分類してください。', candidate: '分類。',
    cases: example.cases.map((c, i) => ({ ...c, input: ['配達', '返金'][i] })),
  }]);
  const calls = [];
  const expected = [];
  const results = [];
  for (const { language, task, baseline, candidate, cases } of groups) {
    for (const { id, input } of cases) {
      for (const content of [baseline, candidate]) {
        expected.push([{ role: 'system', content }, { role: 'user', content: input }]);
      }
      results.push({ language, task, id,
        baseline: { input: 20, output: 2, reason: 'stop', correct: true },
        candidate: { input: 11, output: 4, reason: 'stop', correct: false },
      });
    }
  }
  async function chat(messages) {
    calls.push(messages);
    const group = groups.find(g => [g.baseline, g.candidate].includes(messages[0].content));
    const item = group.cases.find(c => c.input === messages[1].content);
    const before = messages[0].content === group.baseline;
    return { input: before ? 20 : 11, output: before ? 2 : 4, total: before ? 22 : 15,
      response: before ? ' ' + item.expected + '\n' : 'unpublished reply', reason: 'stop' };
  }
  assert.deepEqual(await compareRound(groups, 1, chat), results);
  assert.deepEqual(await compareRound(groups, 2, chat), [...results].reverse());
  assert.deepEqual(calls, [...expected, ...expected.toReversed()]);
});
