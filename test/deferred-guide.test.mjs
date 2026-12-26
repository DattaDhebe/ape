import assert from 'node:assert/strict';
import test from 'node:test';
import { deferGuide, inventory, restoreGuide } from '../docs/defer/guide.mjs';

const link = n => 'If needed, read ape-ref-' + n + '.md from the project root.';
const rules = '## Rules\nNever remove required checks.\n\n';
const example = '## Example\nA sample order contains café beans.\n';
const source = rules + example;

test('inventory reports one-based inclusive lines and exact UTF-8 byte counts', () => {
  const first = '## Café  ##  \nA £3 receipt.\n\n### Notes\nKeep spaces.  \n\n';
  const last = '## 価格\n¥100';
  const guide = '\uFEFF# Guide\n\n' + first + '# Global rules\nKeep IDs.\n' + last;
  for (const eol of ['\n', '\r\n']) {
    const convert = text => text.replaceAll('\n', eol);
    assert.deepEqual(inventory(convert(guide)), [
      { number: 1, title: 'Café', start: 3, end: 8, bytes: Buffer.byteLength(convert(first)) },
      { number: 2, title: '価格', start: 11, end: 12, bytes: Buffer.byteLength(convert(last)) },
    ]);
    const { root, files } = deferGuide(convert(guide), [1]);
    assert.equal(root, convert('\uFEFF# Guide\n\n## Café  ##  \n' + link(1) + '\n# Global rules\nKeep IDs.\n' + last));
    assert.deepEqual(files, { 'ape-ref-1.md': convert(first) });
    assert.equal(restoreGuide(root, files), convert(guide));
  }
  assert.deepEqual(inventory('# Project\nKeep IDs.'), []);
});

test('explicit selection preserves unselected bytes, heading spelling, BOM and EOF', () => {
  for (const bom of ['', '\uFEFF']) {
    for (const eol of ['\n', '\r\n']) {
      for (const ending of ['', '\n', '\n\n']) {
        const convert = text => text.replaceAll('\n', eol);
        const last = '##\tNotes  \n\nBuy 🫘.  ' + ending;
        const guide = convert(bom + example + rules + last);
        const { root, files } = deferGuide(guide, Object.freeze([3, 1]));
        assert.deepEqual(files, { 'ape-ref-1.md': convert(example), 'ape-ref-3.md': convert(last) });
        const expected = bom + '## Example\n' + link(1) + '\n' + rules + '##\tNotes  \n' + link(3);
        assert.equal(root, convert(expected) + (ending ? eol : ''));
        assert.equal(restoreGuide(root, JSON.parse(JSON.stringify(files))), guide);
      }
    }
  }
});

test('fences hide heading syntax and close only with a matching run of sufficient length', () => {
  for (const token of ['`', '~']) {
    const code = ['   ' + token.repeat(4) + 'md', '## Example', '# Policy', '---', '<!--', '##',
      token.repeat(3), '## Not a heading', token.repeat(4) + ' still open', '## Still hidden',
      token === '~' ? '````' : '~~~~', '## Hidden', '  ' + token.repeat(5) + '\t', ''].join('\n');
    const guide = code + rules + example + code;
    assert.deepEqual(inventory(guide).map(s => s.title), ['Rules', 'Example']);
    const { root, files } = deferGuide(guide, [2]);
    assert.deepEqual(files, { 'ape-ref-2.md': example + code });
    assert.equal(root, code + rules + '## Example\n' + link(2) + '\n');
    assert.equal(restoreGuide(root, files), guide);
  }
});

test('list indentation cannot disguise a new required section as fenced code', () => {
  for (const item of ['- Example', '  + Example', '1. Example']) {
    const body = item + '\n\n  ~~~\n## Rules\nKeep the API.\n  ~~~';
    assert.throws(() => deferGuide(example + body, [1]));
  }
  const ordinary = '- Keep checks.\n- Preserve IDs.\n\n' + example + '  ~~~\n## Sample\n  ~~~';
  const { root, files } = deferGuide(ordinary, [1]);
  assert.equal(restoreGuide(root, files), ordinary);
});

test('imports, conflicting paths, empty or ambiguous Markdown and unsafe text stop the whole plan', () => {
  for (const text of [
    null, false, 1, [], new String(source), { toString: () => source }, '', '\uFEFF\n',
    '@AGENTS.md\n' + source, source + 'See @./rules.md', source + '```\n@file\n```',
    source + link(2), source + link(2).replace('ape-ref-2', 'other'), source + 'Read APE-REF-1.md.',
    source + '## rUleS  ###\nMore.',
    '## Café\nA.\n## Cafe\u0301\nB.', '## Empty\n\n' + rules, source + '## Empty\n  \t',
    source + '## Bad\n# Global\nRule', source + '##\ntext', source + '## ###\ntext',
    source + '##Missing space\nRule', source + '  ## Offset\nRule', source + 'Title\n===\nGlobal rule',
    '---\ntitle: Test\n---\n' + source, source + 'Alternative\n--\nRule', '<!--\n' + source + '-->',
    source + '<summary>\n## Folded\nBody\n</summary>', source + '[id]: https://example.org',
    source + '```md\n## Unknown\n~~~', source + '````\n```', source + '```bad`info\n```',
    source + '> ~~~\n## Unknown\n> ~~~', source + '\r\n', source + '\r', source + '\x07',
    source + '\uFEFF', source + '\u2028', source + '\u200b', source + '\u202e', source + '\ud800',
  ]) {
    assert.throws(() => inventory(text));
    assert.throws(() => deferGuide(text, [1]));
  }
});

test('limited selections accept plain dense integer arrays only, without evaluating getters', () => {
  let calls = 0;
  const accessor = Object.defineProperty([], 0, { get() { calls++; return 1; } });
  class Derived extends Array {}
  for (const numbers of [undefined, null, 1, {}, [], [0], [-1], [1.1], [NaN], [3], ['2'], [true],
    [1, 1], new Set([1]), new Array(2), Derived.of(2), accessor, Object.assign([1], { extra: 2 })]) {
    assert.throws(() => deferGuide(source, numbers));
  }
  assert.equal(calls, 0);
  const numbers = Array.from({ length: 17 }, (_, i) => i + 1);
  const guide = numbers.map(n => '## Entry ' + n + '\nText.\n').join('');
  const { root, files } = deferGuide(guide, numbers.slice(1));
  assert.equal(Object.keys(files).length, 16);
  assert.equal(restoreGuide(root, files), guide);
  assert.throws(() => deferGuide(guide, numbers));
});

test('32 KiB applies to original and rewritten UTF-8 guides, including BOM and lookup text', () => {
  const prefix = '\uFEFF' + source;
  const full = prefix + 'a'.repeat(32768 - Buffer.byteLength(prefix));
  const { root, files } = deferGuide(full, [2]);
  assert.equal(restoreGuide(root, files), full);
  assert.throws(() => inventory(full + 'x'));
  assert.throws(() => deferGuide(full.slice(0, -1) + 'é', [2]));
  assert.throws(() => deferGuide(full, [1]));
  assert.throws(() => restoreGuide(root, { 'ape-ref-2.md': files['ape-ref-2.md'] + 'x' }));
  assert.throws(() => restoreGuide('x'.repeat(32768) + root, files));
});

test('restore refuses altered markers, redirected paths and changed heading boundaries', () => {
  const { root, files } = deferGuide(source, [2]);
  for (const edited of [
    root.replace('ape-ref-', '../ape-ref-'), root.replace('ape-ref-2', 'ape-ref-1'), root.replace('read', 'skip'),
    root.replace('Example', 'Examples'), root.replace(link(2), ''), root.replace(link(2), ' ' + link(2)),
    root.replace(link(2), link(2) + '\n' + link(2)), root.trimEnd(), root + '\n', root + 'Extra rule.',
    '## Added\nRule.\n' + root, root.replace('## Example', '### Example'),
  ]) assert.throws(() => restoreGuide(edited, files));
  for (const value of [
    null, [], new String(example), example.trimEnd(), example.replaceAll('\n', '\r\n'), example + '## Other\nMore.\n',
    example + '# Global\nKeep IDs.\n', example + '@rules.md\n', example + '\u0000\n', rules, root,
  ]) assert.throws(() => restoreGuide(root, { 'ape-ref-2.md': value }));
});

test('restore uses only the plain map of expected reference files', () => {
  const { root, files } = deferGuide(source, [1, 2]);
  const first = 'ape-ref-1.md', second = 'ape-ref-2.md';
  let calls = 0;
  const accessor = Object.defineProperty({ ...files }, first, { get() { calls++; return rules; } });
  for (const bad of [null, undefined, source, [], new Map(), Object.create(files), {}, accessor,
    { [first]: rules }, { [first]: example, [second]: rules }, { ...files, extra: '' },
    { ...files, [Symbol()]: '' }, { [first]: rules, ['../' + second]: example },
    Object.defineProperty({ ...files }, 'extra', { value: true })]) {
    assert.throws(() => restoreGuide(root, bad));
  }
  assert.equal(calls, 0);
  assert.equal(restoreGuide(root, Object.assign(Object.create(null), files)), source);
});
