import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { exactAnswer, wordCount, writingPass } from '../eval/agent/folders/content.mjs';

const read = path => JSON.parse(readFileSync(new URL('../eval/agent/' + path, import.meta.url), 'utf8'));
const requests = read('scoped/requests.json').filter(t => !t.id.startsWith('code-'));
const answers = read('folders/answers.json');
const items = requests.map(r => ({ ...r, workload: r.id.split('-')[0], ...answers.find(a => a.id === r.id) }));
const tasks = workload => items.filter(t => t.workload === workload);

test('the twelve non-code requests have exactly one key or four writing criteria each', () => {
  assert.equal(requests.length, 12);
  assert.deepEqual(answers.map(a => a.id).sort(), requests.map(r => r.id).sort());
  for (const item of tasks('writing')) {
    assert.equal(item.rubric.length, 4);
    assert.ok(item.rubric.every(rule => typeof rule === 'string' && rule.trim()));
    const range = item.request.match(/\d+–\d+/u)[0];
    assert.ok(item.rubric[3].includes(range + ' words inclusive'));
    assert.match(item.rubric[3], /whitespace-separated token containing a letter or digit/);
    assert.equal(exactAnswer(item, 'text'), false);
  }
});

test('extraction uses the latest details, exact types, leading zeros and explicit null', () => {
  const responses = [
    '{"prepaid":true,"total_cents":8450,"cartons":6,"purchase_id":"P-0047"}',
    '{"quantity":2,"order_number":"00831","pickup":true,"colour":"green"}',
    '{"callback_requested":true,"ticket":"IN-602","replies":5,"assignee":null}',
    '{"start":"09:30","date":"2027-05-10","duration_minutes":90,"capacity":14}',
  ];
  for (const [i, task] of tasks('extraction').entries()) {
    const reply = responses[i];
    assert.ok(exactAnswer(task, ' \n' + reply + '\r\n'));
    for (const bad of [undefined, null, JSON.parse(reply), 'null', '[' + reply + ']', reply + ' extra',
      'Here you go. ' + reply, reply + reply, '```json\n' + reply + '\n```', '{"other":false,' + reply.slice(1)]) {
      assert.equal(exactAnswer(task, bad), false);
    }
  }
  const [stock, pickup, support, event] = tasks('extraction');
  for (const price of ['"8450"', '8450.00000000000001', '845e1', '84.50']) {
    assert.equal(exactAnswer(stock, responses[0].replace('8450', price)), false);
  }
  assert.equal(exactAnswer(stock, responses[0].replace('true', '1')), false);
  assert.equal(exactAnswer(pickup, responses[1].replace('00831', '831')), false);
  assert.equal(exactAnswer(pickup, responses[1].replace('green', 'blue')), false);
  assert.equal(exactAnswer(support, responses[2].replace('null', '"null"')), false);
  assert.equal(exactAnswer(support, responses[2].replace(',"assignee":null', '')), false);
  assert.equal(exactAnswer(event, responses[3].replace('09:30', '09:15')), false);
  assert.equal(exactAnswer(event, responses[3].replace('14', '11')), false);
});

test('escaped members are valid once and fail if repeated even with identical values', () => {
  const task = tasks('extraction')[3];
  const rest = '"date":"2027-05-10","duration_minutes":90,"capacity":14}';
  const escaped = '"st\\u0061rt":"09\\u003a30",';
  assert.ok(exactAnswer(task, '{' + escaped + rest));
  for (const duplicate of ['"start":"09:15",', '"start":"09:30",', escaped]) {
    assert.equal(exactAnswer(task, '{' + duplicate + escaped + rest), false);
  }
});

test('classification respects supplier, verification and inclusive time and stock boundaries', () => {
  const labels = ['PAY', 'HOLD', 'CREDIT', 'LOW'];
  for (const [i, task] of tasks('classification').entries()) {
    const label = labels[i];
    assert.ok(exactAnswer(task, ' ' + label + '\n'));
    for (const bad of [label.toLowerCase(), label + '.', label + ' because', '"' + label + '"',
      labels[(i + 1) % 4], '', null]) assert.equal(exactAnswer(task, bad), false);
  }
});

test('writing counts letter or number tokens, including times, contractions and hyphenated words', () => {
  assert.equal(wordCount('  6 pm   6pm 10:00 a.m.\n'), 5);
  assert.equal(wordCount("Doesn't it? Please bring closed-toe shoes!"), 6);
  assert.equal(wordCount('Step-free access — east entrance.\n• Thank you!'), 6);
  assert.equal(wordCount(' \n — ...'), 0);
});

test('each of four criteria needs two of three votes, with no incomplete ballots', () => {
  const good = [true, true, true, true];
  assert.ok(writingPass([[false, true, true, true], [true, false, true, true], [true, true, false, false]]));
  for (let i = 0; i < 4; i++) {
    const dissent = good.with(i, false);
    assert.equal(writingPass([dissent, good, dissent]), false);
  }
  for (const invalid of [null, [], [good, good], [good, good, good, good], [good, good, null],
    [good, good, good.slice(1)], [good, good, good.with(0, 1)], [good, good, new Array(4)], new Array(3)]) {
    assert.throws(() => writingPass(invalid));
  }
});
