import test from 'node:test';
import assert from 'node:assert/strict';
import { choose, inspectReply, assemble } from '../profiles/validated.mjs';

const samples = [
  ['extraction', 'The pickup note says booth 17 closes at noon. Return only one JSON object with booth as a number and closing as a string.'],
  ['writing', 'Rédige une courte annonce en français de 35 à 49 mots. Les ateliers du mardi auront lieu au premier étage.'],
  ['code', 'Corrige el error de la función que suma uno de más. Devuelve solo la función JavaScript corregida.\nfunction add(x) { return x + 2; }'],
  ['classification', 'Classify a calendar hold. Use soft when tentative, firm when confirmed, or drop if cancelled. Return only the label. The booking is confirmed.'],
];
const fence = (kind, answer) => '\x60\x60\x60' + kind + '\r\n' + answer + '\r\n\x60\x60\x60';

test('detects four separate output needs, without guessing when user intent is unclear', () => {
  for (const [workload, request] of samples) {
    assert.equal(choose(request)?.topic, workload);
    for (const extra of ['Previous answer. ', 'Explain this. ', 'Also write a review. ', 'Traduce al alemán. ',
      'Open report.md. ', 'Attends mon accord. ', 'Only evaluate this prompt. ', 'No respondas. ', '\u200d']) {
      assert.equal(choose(extra + request), null);
    }
  }
  for (const request of ['', null, 'Extract it', 'x'.repeat(8200), samples[0][1] + ' ' + samples[1][1],
    samples[0][1].replace('only ', ''), 'Here is a quotation. "' + samples[0][1] + '"']) {
    assert.equal(choose(request), null);
  }
});

test('a selected role can only change formatting after a successful local check', () => {
  const check = (i, answer) => inspectReply(samples[i][1], answer, choose(samples[i][1]));
  const json = '{"ville":"Bâle","étages":[1,2]}';
  const js = 'function add(x) { return x + 1; }';
  for (const [i, tag, text] of [[0, 'json', json], [2, 'javascript', js]]) {
    assert.deepEqual(check(i, fence(tag, text)), { text, retry: false });
    assert.deepEqual(check(i, text), { text, retry: false });
    assert.equal(check(i, 'Here it is\n' + fence(tag, text)).retry, true);
    assert.equal(inspectReply('', fence(tag, text), null).text, fence(tag, text));
  }
  assert.equal(check(0, '{"x":1,"x":2}').retry, true);
  assert.equal(check(2, 'function other(x) {}').retry, true);
  assert.equal(check(2, 'function add(x) { + }').retry, true);
  assert.equal(check(3, 'drop').retry, false); // format can pass even with incorrect facts
  assert.equal(check(3, 'FIRM').retry, true);
  assert.equal(check(3, 'firm now').retry, true);
  for (const n of [34,35,43,49,50]) assert.equal(check(1, 'un '.repeat(n)).retry, n < 35 || n > 49);
});

test('never changes an unknown installation or a client packet that fails its layout checks', () => {
  const original = { input: [], previous_response_id: 'unknown' };
  for (const agent of ['codex','claude']) {
    const run = assemble({ agent, original, request: samples[0][1] }, '.', 'unknown', true);
    assert.equal(run.packet, original);
    assert.equal(run.verified, false);
    assert.equal(run.choice, null);
  }
});
