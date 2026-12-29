import test from 'node:test';
import assert from 'node:assert/strict';
import { choiceRequest } from '../profiles/choice-request.mjs';
import { screen } from '../eval/agent/choice-screen/screen.mjs';

test('the candidate requires a single output and evidence of alternatives', () => {
  const request = 'We sort into Green for clean, Gray for draft and Pink for flagged. The item was flagged. Give only the tag.';
  assert.equal(choiceRequest(request), true);
  for (const text of [
    request.replace('only', 'also'), request + ' Explain your choice.',
    'Please fix the tests. ' + request, 'Read notes.md. ' + request,
    request.replace('only', 'on\u200bly'), '"' + request + '"',
    'I have a list that we discussed before the meeting, and a piece of paper. Give only the tag.',
    'a'.repeat(2048) + request, null, {},
  ]) assert.equal(choiceRequest(text), false);
});

test('independent single-choice screen reports 7/24 with no control hits and stops before inference', async () => {
  const { hash, rows, ready } = await screen();
  assert.equal(hash, '20d44397490078f75e0e9164245cbe15ec6e56c53ca309bd9888fa8d081ba9ce');
  assert.equal(ready, false);
  assert.deepEqual(rows.map(r => r.mistakes), [[], [], [], [], [], []]);
  assert.deepEqual(rows.map(r => r.selected), [
    [], ['request-02', 'request-03', 'request-07'], [], ['request-12', 'request-14'], [], ['request-17', 'request-22'],
  ]);
});
