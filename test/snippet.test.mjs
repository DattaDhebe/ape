import assert from 'node:assert/strict';
import test from 'node:test';
import { editAdvice, replaceOnce, tip } from '../profiles/snippet.mjs';

const path = 'src/printer.mjs';
const source = '// café 🥝\r\n'.repeat(44) + 'export const print = x => x + 1;\r\n';
const approved = { path, source, exactReplacement: true };
const block = text => ({ type: 'text', text });
const read = (text = source, file = path) => ({
  name: 'read_file', args: { path: file }, result: { isError: false, content: [block(text)] },
});

test('a trusted exact-edit host adds one separate block per task and leaves the file block untouched', () => {
  const event = read();
  Object.freeze(event.result.content[0]);
  Object.freeze(event.result.content);
  Object.freeze(event.result);
  for (let i = 0; i < 2; i++) {
    const advise = editAdvice(approved);
    const reply = advise(event);
    assert.deepEqual(reply, { isError: false, content: [block(source), block(tip)] });
    assert.equal(reply.content[0], event.result.content[0]);
    assert.equal(advise(event), event.result);
    assert.deepEqual(event, read());
  }
});

test('edit advice requires host opt-in and an explicit relative JavaScript source', () => {
  const event = read();
  for (const exactReplacement of [undefined, false, null, 1, 'true']) {
    assert.equal(editAdvice({ ...approved, exactReplacement })(event), event.result);
  }
  for (const file of ['', '../a.js', 'src/../a.js', '/src/a.js', 'x\\a.js', 'a.txt', '.hidden/a.js',
    'a.ts', 'a.js?x', 'a.js:stream', 'lib//a.js', 'x'.repeat(198) + '.js']) {
    const input = read(source, file);
    assert.equal(editAdvice({ ...approved, path: file })(input), input.result);
  }
  for (const file of ['module.cjs', 'src/sub-dir/a_1.js', 'x'.repeat(197) + '.js']) {
    assert.equal(editAdvice({ ...approved, path: file })(read(source, file)).content.length, 2);
  }
});

test('invalid, too small, oversized or already annotated source stays untouched', () => {
  const boundary = '🥝'.repeat(16384);
  for (const text of ['x'.repeat(499), ' '.repeat(500), source + tip, source + '\0', source + '\ud800',
    source + '\udfff', 'x'.repeat(65537), boundary + 'a', null, []]) {
    const event = read(text);
    assert.equal(editAdvice({ ...approved, source: text })(event), event.result);
  }
  for (const text of ['x'.repeat(500), boundary]) {
    assert.equal(editAdvice({ ...approved, source: text })(read(text)).content.length, 2);
  }
});

test('partial reads, different paths, stale content and ambiguous results do not consume the advice', () => {
  const advise = editAdvice(approved);
  const event = read();
  for (const other of [
    read(source, 'src/Printer.mjs'), read(source.replaceAll('\r\n', '\n')), read(source + ' '),
    read(source.normalize('NFD')), { ...event, name: 'search' }, { ...event, args: { path, start: 1 } },
    { ...event, args: { path, end: 44 } }, { ...event, args: Object.create({ path }) },
    { ...event, args: {} }, { ...event, result: null },
    { ...event, result: { ...event.result, isError: true } },
    { ...event, result: { content: [block(source)] } },
    { ...event, result: { ...event.result, metadata: {} } },
    ...[[], [null], [block(source), block('extra')], [{ ...block(source), hint: 'extra' }],
      [{ type: 'image', text: source }]].map(content => ({ ...event, result: { isError: false, content } })),
  ]) assert.equal(advise(other), other.result);
  assert.equal(advise(event).content.length, 2);
});

test('a write to the approved path closes the window even on a failed write', () => {
  for (const isError of [false, true]) {
    for (const file of [path, 'other.js']) {
      const advise = editAdvice(approved);
      const write = { name: 'write_file', args: { path: file }, result: { content: [], isError } };
      assert.equal(advise(write), write.result);
      assert.equal(advise(read()).content.length, file === path ? 1 : 2);
    }
  }
});

const edit = (snapshot, oldText, content) => replaceOnce({ snapshot, current: snapshot, oldText, content });

test('replacement treats both strings literally and preserves unrelated Unicode and line endings', () => {
  const original = '\uFEFF🥝\r\n[a-z]+.*\r\ncafé\n';
  const literal = '$1 $$ $& $\' \\n';
  assert.equal(edit(original, '[a-z]+.*', literal), '\uFEFF🥝\r\n' + literal + '\r\ncafé\n');
  assert.equal(edit(original, '\r\n[a-z]+.*', ''), '\uFEFF🥝\r\ncafé\n');
  assert.equal(edit(original, 'café'.normalize('NFD'), 'fruit'), null);
  assert.equal(edit(original, '[a-z]+.*\n', 'fruit'), null);
});

test('missing, stale, overlapping, ambiguous and no-op replacements are rejected', () => {
  assert.equal(replaceOnce(), null);
  const approvedEdit = { snapshot: source, current: source, oldText: 'x + 1', content: 'x' };
  for (const change of [{ current: source + ' ' }, { current: source.slice(1) }, { snapshot: undefined },
    { oldText: 'X + 1' }, { oldText: '' }, { oldText: '\r\n' }, { content: 'x + 1' }, { content: null }]) {
    assert.equal(replaceOnce({ ...approvedEdit, ...change }), null);
  }
  assert.equal(edit('abc-abc', 'abc', 'x'), null);
  assert.equal(edit('ababa', 'aba', 'x'), null);
  assert.equal(edit('aaa', 'aa', 'x'), null);
});

test('replacement bounds both the inputs and the assembled text by UTF-8 byte length', () => {
  const limit = 'é'.repeat(32768);
  assert.equal(edit('x', 'x', limit), limit);
  assert.equal(edit(limit, limit, 'x'), 'x');
  assert.equal(edit('xy', 'x', limit), null);
  for (const invalid of [limit + 'x', 'x\0y', 'x\ud800', 'x\udfff']) {
    assert.equal(edit(invalid, 'x', 'y'), null);
    assert.equal(edit('x', 'x', invalid), null);
  }
  assert.equal(edit('🥝', '\ud83e', 'x'), null);
});
