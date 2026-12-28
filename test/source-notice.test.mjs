import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { trackedAsk } from '../ask.mjs';
import { sourceNotice } from '../profiles/source-notice.mjs';

const note = sourceNotice('Use stock.txt.');
test('a literal document name is only a capability reminder, even for negation or multiple files', () => {
  assert.match(note, /File mention.*no file-reading tools/);
  assert.doesNotMatch(note, /stock|txt|Use |saved|incorrect/);
  for (const request of [
    'Please review `data/locations.md`.', 'Lee álbum/día.csv.', 'Consulte «Été.TSV» puis réponds.',
    'सारांश द्या अहवाल/खर्च.txt', '请看 目录/报表.json。', 'ابدأ من تقرير.yaml',
    'Use data.2026.YML', 'What is in notes\\report.md?', 'Read one.csv and two.csv.',
    'Do not open ticket.md.', 'The example says “read blank.json”.', 'Return only JSON.\nagenda.txt',
  ]) assert.equal(sourceNotice(request), note, request);
  for (const request of [null, undefined, 3, [], {}, '', 'What time is it?', 'Return JSON.', 'Read .md',
    'See https://example.org/a.json', 'abc.jsonl', 'report.md.bak', 'notes.txt2', 'notes.md_extra',
    'a'.repeat(65537) + '.txt']) assert.equal(sourceNotice(request), '');
});

test('tracking changes only the status and preserves a single call, exact answer, usage and ratings', async () => {
  const turn = Object.freeze({ request: 'From records.txt, return JSON with the number of words.' });
  const result = Object.freeze({ input: 24, output: 5, cacheRead: 33, cacheWrite: 0 });
  const original = Object.freeze({ status: 'Measured.', text: '{"count":5}', result });
  let calls = 0;
  const handle = async sent => { calls++; assert.equal(sent, turn); return original; };
  const tracked = await trackedAsk(handle)(turn);
  assert.equal(calls, 1);
  assert.equal(tracked.text, original.text);
  assert.equal(tracked.result, result);
  assert.equal(tracked.status, 'Measured.\nFull reply · 1 word.\n' + note);
  assert.doesNotMatch(tracked.status, /records\.txt/);
  assert.equal(await trackedAsk(handle, true)(turn).then(r => r.status), 'Measured.\nFull reply · 1 word.');
  assert.equal(calls, 2);
  await assert.rejects(trackedAsk(async () => { throw Error('stop'); })(turn), /stop/);
});

test('the first document mention gives one reminder per session, including retries', async () => {
  const answer = { status: 'No change.', text: 'OK' };
  const start = () => trackedAsk(async () => answer);
  for (const ask of [start(), start()]) {
    assert.equal(await ask({ request: 'Say hello.' }), answer);
    assert.equal((await ask({ request: 'Use list.csv.' })).status, 'No change.\n' + note);
    assert.equal(await ask({ request: 'Use list.csv.' }), answer);
    assert.equal(await ask({ request: 'Read report.md.' }), answer);
  }
});

test('the installer archive contains the notice without experimental selectors or records', async () => {
  const { files } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.ok(files.includes('profiles/source-notice.mjs'));
  assert.ok(!files.some(p => /profiles\/(?:approved-turn|approved-request|reading)\.mjs|eval\/agent\/(?:approved|reading)\//.test(p)));
});
