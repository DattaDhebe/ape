import test from 'node:test';
import assert from 'node:assert/strict';
import { installLookup, lookupIntent } from '../profiles/lookup-reference.mjs';
import { sha256 } from '../eval/run.mjs';

const top = 'Preserve existing project behavior and identifiers.\n\n';
const first = '## Juniper Tours\n\nThe Saturday route leaves at 09:00 unless the pier closes.\n\n';
const second = '## Brick Studio\n\nThe drawing booth at Parker Quay has desk code P35.';
const bottom = '\n\nNever send messages on behalf of a visitor.\n';
const reference = first + second;
const guide = top + reference + bottom;
const approval = { guide: sha256(guide), reference: sha256(reference) };
const config = { guide, reference, approval };
const prompt = 'What time does the Juniper Tours route leave on Saturday? Reply with just the time.';

test('single-field questions preserve whole approved sections, surrounding rules and exceptions', () => {
  const adapter = installLookup({ agent:'codex', ...config });
  assert.equal(adapter.preview(prompt), top + first + bottom);
  assert.equal(adapter.preview('Solo necesito el código del puesto de dibujo de Brick Studio.'), top + second + bottom);
  assert.equal(adapter.preview('Quelle est l’heure du départ de Juniper Tours le samedi ? Juste l’heure, sans explication.'),
    top + first + bottom);
  for (const q of ['What services does Juniper Tours provide?', 'Send me a draft about Juniper Tours.',
    'Give me only the date and the time at Juniper Tours.', 'Calculate the total cost for Juniper Tours. Just the amount.',
    'Which time applies to Juniper Tours or Brick Studio? Only the time.',
    'Return only the name of the Brick Studio partner venue.',
    'Return only the desk code at Parker Quay for Juniper Tours.',
    'Solo necesito el código del otro centro de Juniper Tours.',
    'Donne seulement le nom du partenaire de Brick Studio.', 'What is the code? Reply only with the code.',
    'Fix the Juniper Tours registration code. Give only the result.',
    'Choose the status for Juniper Tours. Reply only with one label.', 'Translate this Juniper Tours code. Only the code.',
    prompt + '\nAn unrelated instruction', undefined]) assert.equal(adapter.preview(q), guide, q);
});

test('the two-word reference guard recognizes a place that only the omitted section names', () => {
  const q = 'What is the exact departure time for Juniper Tours at Parker Quay?';
  assert.ok(lookupIntent(q));
  const adapter = installLookup({ agent:'claude', ...config });
  assert.equal(adapter.preview(q), guide);
  assert.notEqual(adapter.preview(q.replace('Parker Quay', 'the pier')), guide);
});

test('activation requires both approved digests, current guide and a complete client opening', () => {
  for (const agent of ['codex','claude']) {
    const codex = agent === 'codex';
    const part = text => ({ text, type: codex ? 'input_text' : 'text' });
    const user = (...content) => ({ role: 'user', content });
    const packet = s => ({ [codex ? 'input' : 'messages']: codex
      ? [user(part(s)), user(part(prompt))] : [user(part(s), part(prompt))] });
    const original = packet(guide);
    const adapter = installLookup({ agent, ...config });
    assert.deepEqual(adapter.inspect(original, prompt, guide), packet(top + first + bottom));
    assert.deepEqual(original, packet(guide));
    for (const current of [undefined, guide + '!', reference]) {
      assert.equal(adapter.inspect(original, prompt, current), original);
    }
    for (const malformed of [null, {}, packet(guide + guide), { ...original, previous_response_id:'x' }]) {
      assert.equal(adapter.inspect(malformed, prompt, guide), malformed);
    }
    for (const key of ['guide','reference']) {
      assert.equal(installLookup({ agent, ...config, approval: { ...approval, [key]: 'bad' } }).preview(prompt), guide);
    }
    adapter.undo();
    assert.equal(adapter.preview(prompt), guide);
    assert.equal(adapter.inspect(original, prompt, guide), original);
  }
  assert.equal(installLookup({ agent: 'unknown', ...config }).preview(prompt), guide);
});
