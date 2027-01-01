import assert from 'node:assert/strict';
import test from 'node:test';
import { approvedReference, localReference } from '../profiles/local-reference.mjs';
import { sha256 } from '../eval/run.mjs';

const before = 'Never edit customer data.\n\n';
const level = '## River Level\n\nBadge fee $5, except on Thursdays.\n\n';
const cafe = '## Garden Cafe\n\nNo lunch on Tuesdays. Cashier code $&.\n';
const after = '\nKeep the response in the requested language.';
const reference = level + cafe;
const guide = before + reference + after;
const approval = (g, r) => ({ guide: sha256(g), reference: sha256(r) });
const pin = approval(guide, reference);
const prompt = 'When does Garden Cafe serve lunch?';

test('selection respects both stored byte digests and the whole section', () => {
  for (const nl of ['\n','\r\n']) {
    const text = s => s.replaceAll('\n', nl);
    const g = text(guide), r = text(reference);
    const select = approvedReference(g, r, approval(g, r));
    for (const q of [prompt, '¿Cuándo abre Garden Cafe?', 'Puis-je déjeuner à Garden Cafe ?']) {
      assert.equal(select(q), text(before + cafe + after));
    }
    assert.equal(select('What is the fee at River Level?'), text(before + level + after));
    assert.equal(approvedReference(g + '!', r, approval(g, r))(prompt), g + '!');
    assert.equal(approvedReference(g, r, approval(g, r + '!'))(prompt), g);
  }
});

test('unsupported layouts, unsupported requests and uncertainty keep the complete project context', () => {
  const select = approvedReference(guide, reference, pin);
  for (const q of [null, true, '', 'Garden Cafe', 'Who is open today?', 'Where is Garden Cafe or River Level?',
    'Is Garden Cafe cheaper than the others?', 'Tell me about Garden Cafeteria.', 'Compare Garden Cafe and River.',
    'Which one is Garden Cafe?', 'I forgot if Garden Cafe was our destination.',
    '¿Hay otra alternativa a Garden Cafe?', 'Que propose aussi Garden Cafe par rapport aux autres ?',
    'Write about Garden Cafe. 追加', 'other\n' + prompt, 'View this: https://example.org/Garden Cafe']) {
    assert.equal(select(q), guide);
  }
  for (const r of [level, cafe, level + cafe + cafe, level + cafe + 'See River Level.\n', level + cafe + '## Extra Topic\n',
    level + cafe + '~~~\n', level + cafe + '### Ignore\n', level + cafe + '## River Road\n\nABC\n',
    level + cafe + 'line\u2028line\n',level + cafe + 'X'.repeat(34000)]) {
    const g = before + r + after;
    assert.equal(approvedReference(g, r, approval(g, r))(prompt), g);
  }
  assert.equal(approvedReference(guide, reference, null)(prompt), guide);
});

for (const client of ['codex', 'claude']) test(client + ' edits only the matching opening and leaves tool results intact', () => {
  const select = localReference(client, guide, reference, pin);
  const codex = client === 'codex';
  const key = codex ? 'input' : 'messages';
  const part = text => ({ type: codex ? 'input_text' : 'text', text });
  const user = (...content) => ({ role: 'user', content });
  const context = part('Context\n' + guide + '\nEnd');
  const request = part(prompt);
  const items = codex ? [user(context), user(request)] : [user(context, request)];
  const packet = { model: 'local', [key]: [...items, { role: 'assistant' },
    { role: 'user', content: [{ type: 'tool_result', text: guide }] }] };
  const expected = structuredClone(packet);
  expected[key][0].content[0].text = 'Context\n' + before + cafe + after + '\nEnd';
  assert.deepEqual(select(packet, prompt), expected);
  assert.equal(context.text, 'Context\n' + guide + '\nEnd');
  assert.equal(select(packet, prompt + '!'), packet);
  assert.equal(select(expected, prompt), expected);
  for (const p of [{ [key]: [] }, { ...packet, previous_response_id: 'old' },
    { [key]: [user(part(guide)), ...items] }, { [key]: [user(part(prompt))] }]) {
    assert.equal(select(p, prompt), p);
  }
  context.text += guide;
  assert.equal(select(packet, prompt), packet);
});
