import test from 'node:test';
import assert from 'node:assert/strict';
import { wordNotice, withWordCount } from '../profiles/reply-length.mjs';

test('a count for tracked replies never infers a target or assumes the limit applies to the whole reply', () => {
  for (const input of ['Use 12 to 19 words.', 'Give me a 20-word title and a caption.',
    'Here is sample text with the word “three”.', 'Explain how a program counts WORDS.']) {
    assert.equal(wordNotice(input, 'Hello, — 21–34\nकोडिंग'), 'Full reply · 3 words.');
    assert.equal(wordNotice(input, '11:30'), 'Full reply · 1 word.');
    assert.equal(wordNotice(input, '  ...'), 'Full reply · 0 words.');
  }
  for (const input of ['Return a password.', 'Explain a crossword.', 12, null]) assert.equal(wordNotice(input, 'private'), '');
  assert.equal(wordNotice('Five words', undefined), '');
  assert.equal(wordNotice('Use one word', 'x'.repeat(65537)), '');
});

test('the measured turn has one call and the exact original reply, usage and settings', async () => {
  const turn = Object.freeze({ request: 'A short reply in 15 to 25 words on a private topic.', agent: 'codex' });
  const output = Object.freeze({ text: '  A private answer.\n', status: 'Local.', result: { input: 6, output: 9 } });
  let calls = 0;
  const ask = withWordCount(async original => {
    assert.equal(original, turn);
    calls++;
    return output;
  });
  const result = await ask(turn);
  assert.equal(calls, 1);
  assert.deepEqual(result, { ...output, status: 'Local.\nFull reply · 3 words.' });
  assert.equal(result.result, output.result);
  assert.equal(await withWordCount(async () => output)({ request: 'Calculate two plus two' }), output);
  await assert.rejects(withWordCount(async () => { throw Error('Unavailable'); })(turn), /Unavailable/);
});
