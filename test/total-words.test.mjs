import test from 'node:test';
import assert from 'node:assert/strict';
import { readText } from '../eval/run.mjs';
import { totalWords, wordCue, measuredLength } from '../profiles/total-words.mjs';

test('the initial detector screen is a development set for whole-response detection', async () => {
  const rows = JSON.parse(await readText(new URL('../eval/agent/target/screen.json', import.meta.url)));
  assert.equal(rows.length, 72);
  for (const { id, bounds, request } of rows) {
    const value = totalWords(request);
    assert.deepEqual(value && [value.lo, value.hi], bounds, id);
  }
});

test('derive a target inside the stated range without copying text or approving a reply', () => {
  const a = 'Write a 24–32 word blurb about Neon Canyons.';
  const b = 'What is a caldera? Answer in 24 to 32 words.';
  assert.equal(wordCue(a), wordCue(b));
  assert.match(wordCue(b), /\b30 words total\b/);
  assert.doesNotMatch(wordCue(b), /caldera|Neon|Canyons/);
  for (const n of [20, 24, 32, 51]) {
    assert.deepEqual(measuredLength(a, '7-day!\n— '.repeat(n)), {
      words: n, lo: 24, hi: 32, offset: n < 24 ? n - 24 : n > 32 ? n - 32 : 0,
    });
  }
  for (const answer of [null, '', '  ', '—', 12, 'a'.repeat(16385)]) assert.equal(measuredLength(a, answer), null);
});

test('ignore hidden text, multiple ranges, unsupported inputs, partial constraints and actions', () => {
  const a = 'Write a 24-32 word blurb about Neon Canyons.';
  for (const sample of [
    null, true, {}, a + '\n', a + '\u200D', a + 'x'.repeat(2048), a + ' Or 30 to 45 words.',
    a + ' Preserve the same tone as before.', 'Write the string "A boat in 15–26 words" twice.',
    'Write a note in 28–37 words and email it to Jo.',
    'Write a short story with a final paragraph of 33-50 words.',
    'Write two descriptions in 25–30 words each.',
    'Write a story of about 30–50 words.', 'Write an API that returns a message in 30-40 words.',
    ...['4-20', '17-18', '23-121', '85-25', '17-20', '35 and 75', 'between 20 to 30'].map(t => a.replace('24-32', t)),
  ]) {
    assert.equal(wordCue(sample), '', String(sample));
    assert.equal(measuredLength(sample, 'text'), null);
  }
});
