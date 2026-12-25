import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspect } from '../scripts/check-opencode.mjs';

const rule = (await readFile(new URL('../profiles/coding.md', import.meta.url), 'utf8')).trim();
const policy = 'Preserve project identifiers in all cart operations.';
const child = 'Keep the currency code in uppercase.';
const request = 'Fix the cart total so that an empty cart returns zero. Keep the existing export.';
const packet = (text, user = request) => ({ model: 'qwen3-coder',
  messages: [{ role: 'system', content: text }, { role: 'user', content: user }] });
const coding = { ...packet([policy, child, rule].join('\n')),
  tools: ['read', 'write', 'edit', 'shell'].map(name => ({ function: { name } })) };
const title = packet('Summarize the task as a title.', 'Task ' + request);
const options = { installed: true, child: true, titled: false };

test('OpenCode distinguishes title traffic from the project request regardless of arrival order', () => {
  for (const packets of [[title, coding], [coding, title]]) {
    assert.deepEqual(inspect(packets, options), { main: coding, auxiliary: title });
  }
  assert.equal(inspect([coding], { ...options, titled: true }).main, coding);
  const restored = { ...coding, ...packet(policy) };
  assert.equal(inspect([restored], { child: false, installed: false, titled: true }).main, restored);
});

test('an extra rule, changed message, missing tool or leaked project policy fails the OpenCode check', () => {
  for (const packets of [[coding], [title, title, coding], [coding, coding], [title, { ...coding, tools: coding.tools.slice(1) }],
    [packet('title ' + policy), coding], [packet('other'), coding], [packet('title', request + request), coding],
    ...[policy, child, rule].flatMap(text => [[title, { ...coding, ...packet(coding.messages[0].content + text) }],
      [title, { ...coding, ...packet(coding.messages[0].content.replace(text, '')) }]]),
    [title, { ...coding, ...packet(coding.messages[0].content, request + '!') }]]) {
    assert.throws(() => inspect(packets, options));
  }
  for (const key of Object.keys(options)) {
    assert.throws(() => inspect([coding, title], { ...options, [key]: !options[key] }));
  }
});
