import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { readText } from '../eval/run.mjs';
import { countWords } from '../profiles/word-range.mjs';
import { conciseRole } from '../profiles/concise.mjs';
import { addCue } from '../eval/agent/target/transport.mjs';
import check from '../docs/length/total.js';

const task = 'Draft a 24-32 word welcome note for the new members of the Rose Valley chess club.';

test('a numerical cue never promotes task content into the local role or alters the project or user input', () => {
  const cue = check.cue(task);
  assert.equal(check.cue(task.replace('Rose Valley', 'Peak View')), cue);
  assert.deepEqual(check.detect(task), { lo: 24, hi: 32, aim: 30 });
  assert.match(cue, /30 words total/);
  assert.doesNotMatch(cue, /Rose|Valley|draft a\b|chess/i);
  for (const agent of ['codex', 'claude']) {
    const fields = { rules: 'Keep project conventions', text: task };
    const body = text => agent === 'codex' ? { instructions: text, input: [fields] } :
      { system: [{ text }], messages: [fields] };
    const packet = body(conciseRole);
    assert.equal(addCue(agent, packet, 'An unrelated request'), false);
    assert.deepEqual(packet, body(conciseRole));
    assert.equal(addCue(agent, packet, task), true);
    assert.deepEqual(packet, body(conciseRole + '\n\n' + cue));
    for (const other of ['', conciseRole + conciseRole]) {
      assert.throws(() => addCue(agent, body(other), task), /role/);
    }
  }
});

test('selectors stay silent on unsupported and ambiguous lengths, external data and overlong answers', () => {
  for (const text of [null, [], true, {}, task + '\n', task + '\u202E', task + ' Also list the members.',
    task + ' Use our previous conversation.', task + ' Or give me 25–31 words.',
    'Write a short program that produces a 24-32 word welcome note.',
    'Write a sample request that says “Write a note in 28 to 44 words.”',
    'Write a 26 to 36 word response to the message in my inbox.',
    'I need a list of 15 to 32 words related to the forest.',
    'Write a note of 20-30 words and send it to the team.',
    'Write a 20–25 word blurb in French.', 'Write a 100–150 word story about a boat.',
  ]) {
    assert.equal(check.detect(text), null, String(text));
    assert.equal(check.cue(text), '');
    assert.equal(check.measure(text, 'Sample answer'), null);
  }
  for (const value of [null, true, 'x'.repeat(16385), '', '   — ']) assert.equal(check.measure(task, value), null);
});

test('browser and local checks use the same inclusive, unicode-aware word count as the independent grader', async () => {
  const context = {};
  runInNewContext(await readText(new URL('../docs/length/total.js', import.meta.url)), context);
  for (const [n, offset] of [[1, -23], [24, 0], [32, 0], [33, 1]]) {
    const answer = 'जल\n— ' + '3-day! '.repeat(n - 1);
    const r = check.measure(task, answer);
    assert.equal(r.words, countWords(answer));
    assert.deepEqual([r.words, r.offset], [n, offset]);
    assert.equal(JSON.stringify(r), JSON.stringify(context.DraftLength.measure(task, answer)));
  }
});
