import assert from 'node:assert/strict';
import test from 'node:test';
import { countWords, draftRange, correction, draftCheck } from '../profiles/word-range.mjs';

const request = 'Write a 20–33 word bulletin about the revised weekend hours. Doors open at 10.';
const approved = { readOnly: true, retry: true };
test('select one explicit whole-draft range with facts inline', () => {
  for (const text of [request, 'Please draft a brief 20-33-word reminder for members. Bring a cup.',
    'In 20 to 33 words, summarize today’s theme. Start small and build steadily.',
    'Compose a note to the team. Keep it between 20 and 33 words. We start Friday.']) {
    assert.deepEqual(draftRange(text), [20, 33], text);
  }
});

test('leave conflicting instructions, soft targets, distinct units and quoted tasks unchanged', () => {
  for (const text of [null, {}, 42, ' ', 'Summarize what went wrong in the last call.',
    'Review a post that reads ' + request, 'Do you like this prompt? ' + request,
    'Explain how to write a 20-33 word message for members.', 'Write a note on the 20-33 word sample.',
    'Write a 20-33 line function to sum invoice totals.', 'Draft a note of 20-33 words or just provide a title.',
    'Write a 20-33 word message if the user approves.', 'Write a 20-33 word message if possible.',
    'Write a note in about 20 to 33 words for the students.', request + ' Then write an invitation.',
    ...['No retries.', 'No follow-up.', 'Include a title.', 'Use a file.', 'Save the note.',
      'Make it 12 words.', 'Write a second version.', 'Use these instructions.', 'Do not try again.',
      'Include my credentials.', 'This is hypothetical.', 'Use a maximum of 22 words.'].map(s => request + ' ' + s),
    ...['11-33','20-201','20-20','45-30','21.20-33','1,020-33','20\u200B-33','20-33.5'].map(x => request.replace('20–33',x))]) {
    assert.equal(draftRange(text), null, String(text));
  }
});

test('word count excludes isolated punctuation and respects both endpoints', () => {
  assert.equal(countWords("A-dash, don't  8 am. —  -- ¿Qué? 2:15"), 6);
  for (const n of [19, 20, 33, 34]) {
    const result = correction([20, 33], 'hello '.repeat(n));
    assert.equal(!!result, n === 19 || n === 34);
    if (result) assert.match(result.reason, new RegExp('has ' + n + ' words.*20–33 words.*27'));
  }
  for (const answer of [null, '', '  ', 'No?', 'Sorry, I cannot help.', '{}', 'Need more information.',
    'x'.repeat(8200), 'bad\u200Ddraft']) assert.equal(correction([20, 33], answer), null);
  for (const bounds of [[], [20, '33'], [0, 200], [20, 201], [20.5, 33], [20, 33, 55]]) {
    assert.equal(correction(bounds, 'Short draft.'), null);
  }
});

test('the host must opt in and only the first draft can trigger a correction', () => {
  const draft = 'Arrive at ten for the new schedule.';
  for (const args of [undefined, {}, { retry: true }, { readOnly: true }, { readOnly: 1, retry: true }]) {
    assert.equal(draftCheck(request, args)(draft), null);
  }
  const check = draftCheck(request, approved);
  const first = check(draft);
  assert.equal(first.decision, 'block');
  assert.ok(!first.reason.includes('weekend') && !first.reason.includes('Arrive'));
  assert.equal(check(draft), null);
  const correct = draftCheck(request, approved);
  assert.equal(correct('okay '.repeat(30)), null);
  assert.equal(correct(draft), null);
});
