import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { wordCheck } from '../profiles/accept-words.mjs';

const cli = fileURLToPath(new URL('../entry.mjs', import.meta.url));
function run(args, input = '') {
  const result = spawnSync(process.execPath, [cli, 'accept', ...args], { input, windowsHide: true });
  assert.ifError(result.error);
  return result;
}
const accept = (range, input) => run(['--words', range], input);

test('word ranges are positive, inclusive integers chosen explicitly by the host', () => {
  for (const spec of [null, 4, [], '', '0-1', '3-2', '1-10001', '10001-10001', '1', '1-', '2-03', '01-2',
    '-1-2', '1.2-2', '1-2e2', '1 - 2', '1-2 ', '1-2\n', '١-٢', '2–3', '1-3-4']) {
    assert.equal(wordCheck(spec), null);
  }
  const exact = wordCheck('10000-10000');
  assert.ok(exact('a '.repeat(10000)).accepted);
  assert.ok(!exact('a '.repeat(9999)).accepted);
  assert.ok(!exact('a '.repeat(10001)).accepted);
});

test('accepted replies preserve non-ASCII letters, line endings, indentation and fences', () => {
  for (const [range, text] of [
    ['1-2', '  mètre!\r\n'], ['1-2', 'हवा\t三 — 👀\r\n'],
    ['3-3', '\x60\x60\x60\n  Hello  9-day\n世界\n\x60\x60\x60\n'],
    ['25-35', 'word '.repeat(35)], ['1-1', 'é'.repeat(32768)],
  ]) {
    const bytes = Buffer.from(text);
    const r = accept(range, bytes);
    assert.equal(r.status, 0);
    assert.deepEqual(r.stdout, bytes);
    assert.equal(r.stderr.length, 0);
  }
});

test('out-of-range replies disclose only count and distance, with no accepted output', () => {
  for (const [text, expected] of [
    ['privateValue', /1 word, 2 below the minimum/],
    ['privateValue '.repeat(5), /5 words, 1 above the maximum/],
  ]) {
    const r = accept('3-4', text);
    assert.equal(r.status, 1);
    assert.equal(r.stdout.length, 0);
    assert.match(r.stderr.toString(), expected);
    assert.doesNotMatch(r.stderr.toString(), /privateValue/);
  }
});

test('blank, oversize, malformed UTF-8 and control-bearing replies cannot pass a count', () => {
  for (const text of ['', ' \r\n\t', '!!! — 🚲', 'é'.repeat(32768) + 'x', 'privateValue\u0000',
    'privateValue\u0085', '\uFEFFprivateValue', 'privateValue\u202e', Buffer.from([65, 0xc0, 0x80])]) {
    const r = accept('1-2', text);
    assert.equal(r.status, 1);
    assert.equal(r.stdout.length, 0);
    assert.doesNotMatch(r.stderr.toString(), /privateValue|Counted/);
  }
  for (const text of [null, 2, String.fromCharCode(0xd800), 'x\u001by']) {
    assert.deepEqual(wordCheck('1-2')(text), { accepted: false });
  }
});

test('usage errors never print private arguments or replies', () => {
  const help = run(['--help']);
  assert.equal(help.status, 0);
  assert.match(help.stdout.toString(), /ape accept --words 25-35/);
  for (const args of [['--words'], ['--words', 'privateSpec'], ['--words', '3-2'],
    ['--words', '1-2', 'privateSpec'], ['--words', '1-2', '--json', 'name:string']]) {
    const r = run(args, 'privateValue');
    assert.equal(r.status, 2);
    assert.equal(r.stdout.length, 0);
    assert.deepEqual(r.stderr, help.stdout);
  }
});
