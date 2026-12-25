import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { folderGuide, rebuildGuide } from '../profiles/folder-guide.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const rule = read('../profiles/coding.md').trim();
const handbook = read('../eval/agent/scoped/handbook.md');
const file = 'AGENTS.md';
const close = '## End optional reference';
const block = (path, body = 'Examples for this folder.') =>
  ['## Optional reference (./' + path + ')', body, close].join('\n');
const compile = source => folderGuide(source, file, rule);
const rebuild = (plan, guide = file) => {
  const files = new Map(plan.sections.map(s => [s.path, s.text]));
  return rebuildGuide(plan.root, guide, rule, path => files.get(path));
};

test('both native guides keep the global policy and index only the five owner-marked references', () => {
  for (const guide of [file, 'CLAUDE.md']) {
    const plan = folderGuide(handbook, guide, rule);
    assert.deepEqual(plan.sections.map(s => s.path),
      ['shop', 'inbox', 'events', 'dispatch', 'studio'].map(name => 'packages/' + name));
    assert.ok(plan.root.startsWith(handbook.slice(0, handbook.indexOf('## Optional reference'))));
    assert.equal(plan.root.split(rule).length, 2);
    assert.equal(plan.originalBytes, Buffer.byteLength(handbook));
    assert.equal(plan.bytes, Buffer.byteLength(plan.root));
    for (const { path, text } of plan.sections) {
      assert.equal(plan.root.split(path + '/' + guide).length, 2);
      assert.ok(handbook.includes(text));
      assert.ok(!plan.root.includes(text.split(/\r?\n/)[2]));
      assert.ok(plan.bytes + Buffer.byteLength(text) < plan.originalBytes);
    }
    assert.equal(rebuild(plan, guide), handbook);
  }
});

test('the index preserves interleaved mandatory rules, a BOM, UTF-8 bytes, line endings and EOF', () => {
  for (const eol of ['\n', '\r\n']) {
    for (const bom of ['', '\uFEFF']) {
      for (const tail of ['', '\n', '\n\n']) {
        const source = bom + [block('cart', 'Crème £2.'), '', 'Preserve all IDs.  ',
          'Cover exceptions.', block('cart-tools')].join('\n').replaceAll('\n', eol) + tail.replaceAll('\n', eol);
        const plan = compile(source);
        assert.ok(plan.root.startsWith(bom + 'Optional reference in cart/AGENTS.md'));
        assert.ok(plan.root.includes(eol + eol + 'Preserve all IDs.  ' + eol + 'Cover exceptions.' + eol));
        assert.equal(plan.sections[0].text, block('cart', 'Crème £2.').replaceAll('\n', eol) + eol);
        assert.equal(plan.originalBytes, Buffer.byteLength(source));
        assert.equal(rebuild(plan), source);
      }
    }
  }
});

test('uncertain Markdown, missing boundaries and nested policy headings never produce a partial plan', () => {
  const valid = block('cart');
  for (const source of [
    '', 'Ordinary rules.', null, 1, block('cart', '  \n\t'), close + '\n' + valid,
    valid.replace(close, ''), valid + '\n' + close, block('cart', block('tools')),
    block('cart', 'Example\n## Shared policy\nKeep names.'), block('cart', 'Example\n# Global'),
    block('cart', 'Shared policy\n==\nKeep names.'), block('cart', 'Shared policy\n--\nKeep names.'),
    valid + '\n> ## Optional reference (./other)', valid + '\n  ## End optional reference',
    '    ' + valid, '~~~\n' + valid + '\n~~~', '<!--\n' + valid + '\n-->', '@shared.md\n' + valid,
    rule + '\n' + valid, 'Optional reference in cart/AGENTS.md from the Git root.\n' + valid,
    valid + '\r\n', valid + '\r', valid + '\0', valid + '\u202e', valid + '\ud800', valid + '\uFEFF',
  ]) assert.throws(() => compile(source), 'Unexpectedly accepted ' + JSON.stringify(source));
  assert.throws(() => folderGuide(valid, 'other.md', rule));
  assert.throws(() => folderGuide(valid, file, 'multiple\nlines'));
});

test('invalid folders cannot become targets or trigger reads when reconstructing an index', () => {
  const { root } = compile(block('cart'));
  for (const path of ['', '.', '..', '../other', 'top/../other', '/etc', 'C:/folder', 'a\\b',
    'a//b', 'a/', '.git', 'dir/.config', 'NUL', 'nested/CoM1', 'Vendor', 'node_modules/foo',
    'a b', 'a:b', 'a.', 'A'.repeat(49), 'a/b/c/d/e/f/g/h/i', Array(4).fill('b'.repeat(40)).join('/')]) {
    assert.throws(() => compile(block(path)));
    let reads = 0;
    assert.throws(() => rebuildGuide(root.replace('cart/', path + '/'), file, rule, () => { reads++; }));
    assert.equal(reads, 0);
  }
  for (const [a, b] of [['cart', 'cart'], ['cart', 'CART'], ['cart', 'Cart/ui'], ['cart/ui', 'cart']]) {
    assert.throws(() => compile(block(a) + '\n' + block(b)));
  }
  const sixteen = Array.from({ length: 16 }, (_, i) => block('area' + i)).join('\n');
  assert.equal(compile(sixteen).sections.length, 16);
  assert.throws(() => compile(sixteen + '\n' + block('area16')));
});

test('32 KiB applies to the root plus one local guide in bytes', () => {
  const source = body => 'Global rule.\n' + block('cart', body);
  const base = compile(source('£'));
  const remaining = 32768 - base.bytes - Buffer.byteLength(base.sections[0].text);
  const body = '£' + 'a'.repeat(remaining);
  assert.equal(rebuild(compile(source(body))), source(body));
  assert.throws(() => compile(source(body + 'a')));
  assert.throws(() => compile(source('£'.repeat(16400))));
});

test('wrong index, altered suffix and absent or incompatible local files stop reconstruction', () => {
  const { root, sections } = compile(block('shop'));
  const section = sections[0].text;
  for (const altered of [root.replace('AGENTS.md', 'CLAUDE.md'), root.replace(rule, 'Edited.'), root.trimEnd()]) {
    assert.throws(() => rebuildGuide(altered, file, rule, () => section));
  }
  for (const local of [null, undefined, '', section.trimEnd(), section.replaceAll('\n', '\r\n'), section + '\0\n']) {
    assert.throws(() => rebuildGuide(root, file, rule, () => local));
  }
});
