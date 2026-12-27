import assert from 'node:assert/strict';
import test from 'node:test';
import { summarize } from '../eval/agent/tail/unchanged.mjs';
import { source, protocol } from '../eval/agent/tail/run.mjs';
import comparison from '../docs/tail/unchanged.js';
import { trackedAsk } from '../ask.mjs';

const { unchangedNotice } = comparison;
const code = 'function last(xs) { return xs[xs.length]; }';
const fence = (language, body) => '\x60\x60\x60' + language + '\n' + body + '\n\x60\x60\x60';
const note = unchangedNotice('Corrige esto. ' + code, code);

test('notice detects exact code repeats without echoing the input or deciding correctness', () => {
  assert.match(note, /Unchanged text/);
  assert.doesNotMatch(note, /last|xs|Corrige/);
  for (const request of ['Corrige esto. ', 'Corrige cette fonction.\n\n', 'दुरुस्त करा। ', 'これを直して\n']) {
    assert.equal(unchangedNotice(request + code, code + '\n'), note);
    assert.equal(unchangedNotice(request + code, fence('js', code)), note);
  }
  const py = 'def square(n):\n    return n + n';
  const input = '計算を直して\n' + fence('python', py) + '\n元の形式を保ってください。';
  assert.equal(unchangedNotice(input.replaceAll('\n', '\r\n'), py), note);
  assert.equal(unchangedNotice(input, fence('python', py)), note);
  assert.equal(unchangedNotice(input, fence('js', py)), '');
  assert.equal(unchangedNotice(input, py.replace('    ', '  ')), '');
  assert.equal(unchangedNotice(input, py.replace('+', '*')), '');
});

test('extra text, mixed blocks, substring matches and invalid data give no notice', () => {
  const request = 'Fix this. ' + code;
  for (const reply of [undefined, 1, null, code + ' ', code.slice(0, -1), code.replace('length', 'length - 1'),
    code + '\nMore', 'Explanation\n' + fence('js', code), fence('js', code) + '\n' + fence('js', code),
    '\u202e' + code, '\ud800', 'x'.repeat(65537)]) assert.equal(unchangedNotice(request, reply), '');
  for (const input of [false, null, 'pre' + code, request + '!', fence('js', code) + '\n' + fence('js', code),
    '\x60\x60\x60js\n' + code, 'x'.repeat(65536) + '\n' + code]) assert.equal(unchangedNotice(input, code), '');
  assert.equal(unchangedNotice('Copy the string abcdefghijklmn', 'abcdefghijklmn'), '');
});

test('tracked replies add status only, with one call, no tool use and a full-mode bypass', async () => {
  const answer = Object.freeze({ status: 'Ready', result: Object.freeze({ input: 35, output: 11 }), text: code });
  const turn = Object.freeze({ request: 'Fix this. ' + code });
  let calls = 0;
  const handle = async input => { assert.equal(input, turn); calls++; return answer; };
  const result = await trackedAsk(handle)(turn);
  assert.equal(calls, 1);
  assert.equal(result.status, 'Ready\n' + note);
  assert.equal(result.text, code);
  assert.equal(result.result, answer.result);
  assert.equal(await trackedAsk(handle, true)(turn), answer);
  assert.equal(calls, 2);
  assert.equal(await trackedAsk(async () => answer)({ request: 'Something different' }), answer);
});

test('both public replays reconcile against recorded failures and reject duplicate or unmatched flags', async () => {
  const records = JSON.parse(await source('unchanged.json'));
  const result = await summarize(records);
  const sum = field => result.reduce((n, row) => n + row[field], 0);
  assert.deepEqual(['trials', 'repairs', 'failed', 'flagged', 'correctFlagged', 'other'].map(sum), [256, 64, 55, 18, 0, 0]);
  assert.deepEqual(result.map(r => r.flagged), [0, 0, 1, 1, 0, 6, 6, 4]);
  for (const value of [records[0].hits[0], 'other']) {
    const copy = structuredClone(records);
    copy[0].hits.push(value);
    await assert.rejects(summarize(copy));
  }
});

test('separate block diagnostic retains all four charges outside the matched trial', async () => {
  const { hash, receipts } = JSON.parse(await source('parts.json'));
  assert.equal(hash, (await protocol()).hash);
  assert.equal(receipts.length, 4);
  for (const [agent, tokens] of [['codex', 3903], ['claude', 1565]]) {
    const rows = receipts.filter(r => r.agent === agent);
    assert.deepEqual(rows.map(r => [r.extra, r.pass]), [[false, true], [true, true]]);
    assert.equal(rows.reduce((n, r) => n + r.input + r.cacheRead + r.cacheWrite + r.output, 0), tokens);
  }
});
