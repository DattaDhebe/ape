import test from 'node:test';
import assert from 'node:assert/strict';
import { lengthGuard, selectRange } from '../profiles/word-budget.mjs';

const options = { textOnly: true, allowRetry: true };
const ask = 'Please draft a warm 30–45 word welcome note for our new members.';

test('select only explicit total ranges on a self-contained deliverable', () => {
  for (const request of [ask, 'The library is closed today. Write a note in 30-45 words.',
    'A walk starts at 6pm. Draft a reminder for the club. Use 30-45 words.', 'In 30 to 45 words, explain why snow is white.',
    'I need a post for the garden club. Keep it between 30 and 45 words.',
    'Write a note about the picnic in 30-45 words. Bring a seat.',
    'Draft a 30-45-word bulletin for park visitors. The gate closes at 6:30 pm.']) {
    assert.deepEqual(selectRange(request), [30, 45], request);
  }
});

test('abstain on conflicts, examples, conditions, side effects and confusing scope', () => {
  for (const request of [null, 37, 'Write a 30-45 word caption for the photo.', 'Draft a note in 30-45 words and email it to the team.', ask + '\n', ask + ' One pass only.', ask + ' No  retries.',
    ask + ' Ask me about the venue first.', ask + ' Use the most recent ticket.',
    ask + ' Then post it on our website.', ask + ' Only if we have their address.',
    'Draft a letter. The first paragraph should be 30-45 words.',
    'Write a note discussing the old 30-45 word range.',
    'Write a note quoting “In 30 to 45 words, explain why snow is white.”',
    'Write a note in 30-45 words and a headline.',
    'Write a note in 30-45 words. In total use 60 words.',
    'Write a note in 30 and 45 words.', 'Write a note in 32.30-45 words.',
    'Write a 30-32 word note for visitors.', 'Write a 150-210 word reply.',
    'Write a 40-60 word note with a title.', 'Write a 40-60 word note and save it.']) {
    assert.equal(selectRange(request), null, String(request));
  }
});

test('consent and a text-only host are required, even when a request is recognized', () => {
  for (const settings of [undefined, {}, { textOnly: true }, { allowRetry: true },
    { textOnly: 1, allowRetry: true }, { textOnly: true, allowRetry: 'yes' }]) {
    assert.equal(lengthGuard(ask, settings)('Too short.'), null);
  }
  for (const first of ['Welcome. '.repeat(30), 'Welcome. '.repeat(45), 'Which members?', '', 'I cannot help.']) {
    const check = lengthGuard(ask, options);
    assert.equal(check(first), null);
    assert.equal(check('Too short.'), null);
  }
  const check = lengthGuard(ask, options);
  const result = check('Untrusted text.');
  assert.match(result.reason, /2 words.*30–45 words/);
  assert.doesNotMatch(result.reason, /Untrusted|members/);
  assert.equal(check('Another short draft.'), null);
});
