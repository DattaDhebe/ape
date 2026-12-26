import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { withProject } from '../scripts/check-setup.mjs';
import { decideLabel, parseDecision } from '../docs/fields/decision.mjs';
import { decisionSession } from '../profiles/verdict.mjs';

const q = 'Read job.json. Return PASS if count is at most 5, otherwise HOLD.';
const sample = '{"count":5,"phase":"Blue","flags":[1],"final":false}';
const check = request => decideLabel(request, sample);

test('whole requests preserve exact branch order, spelling and threshold boundaries', () => {
  assert.equal(check(q), 'PASS');
  assert.equal(check(q.replace('at most', 'less than')), 'HOLD');
  assert.equal(check('If count in job.json is at least 5, reply GO; else STOP.'), 'GO');
  assert.equal(check('In job.json, if final is true, return CLOSED. Otherwise return OPEN.'), 'OPEN');
  assert.equal(check('From job.json: say MATCH if phase equals "Blue", otherwise OTHER.'), 'MATCH');
  assert.equal(check('Use job.json. Return MATCH if phase is "blue", otherwise OTHER.'), 'OTHER');
  assert.equal(check('Check job.json, reply READY if count > 0, else WAIT. Label only.'), 'READY');
  for (const [op, accepts] of [['<=',[-1,0]], ['>=',[0,1]], ['>',[1]], ['<',[-1]], ['=',[0]]]) {
    for (const n of [-1,0,1]) {
      assert.equal(decideLabel('If count in job.json ' + op + ' 0, say IN, else OUT.',
        JSON.stringify({ count: n })), accepts.includes(n) ? 'IN' : 'OUT');
    }
  }
});

test('no coercion or implied else branch on missing or invalid data', () => {
  for (const value of [null, '5', true, [], {}, 9007199254740992, 3.14]) {
    assert.equal(decideLabel(q, JSON.stringify({ count: value })), null);
  }
  for (const value of ['{}', '[]', '{"count":4,"count":7}', '{"count":4,"co\\u0075nt":7}',
    '{"count":1e-400}', '{"count":-0}', '{"extra":{"count":1}}', '{', undefined]) {
    assert.equal(decideLabel(q, value), null);
  }
  assert.equal(check(q.replace('at most 5', '"5"')), null);
  assert.equal(check(q.replace('at most 5', 'true')), null);
  assert.equal(check(q.replace('at most 5', 'at most 9007199254740992')), null);
});

test('never accept quotations, edits, another delivery, other sources or an ambiguous comparison', () => {
  for (const request of ['Explain this. ' + q, q + ' Write the result to result.txt.',
    q + ' Explain what happened, then return only the label.', q + '\nNO',
    q.replace('PASS', 'FAIL or PASS'), q.replace('PASS', 'HOLD'),
    q.replace('PASS', 'pass'), q.replace('job.json', 'dir/../job.json'),
    q.replace('job.json', 'job.json or job2.json'), q.replace('5', '5 or final is true'),
    q.replace('5', '5 minutes'), q.replace('5', '05'), q.replace('count', 'not count'),
    q.replace('5', '5\u200b'), q.replace('at most 5', 'about 5'), 'Input: ' + q,
    q.replace('HOLD.', 'HOLD and say why.'), q.repeat(999), '“' + q + '”', null, {}]) {
    assert.equal(parseDecision(request), null);
  }
});

test('approved snapshots expire on file changes, even when a modified file still admits a decision', async () => {
  await withProject(async ({ cwd }) => {
    for (const path of ['job.json', 'other.json']) await writeFile(join(cwd, path), sample);
    const run = await decisionSession(cwd, ['job.json']);
    assert.deepEqual(await run(q), { path: 'job.json', text: 'PASS' });
    assert.equal(await run(q.replace('job.json','other.json')), null);
    await writeFile(join(cwd,'job.json'), '{"count":8}');
    assert.equal(await run(q), null);
  });
});
