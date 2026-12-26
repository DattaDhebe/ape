import assert from 'node:assert/strict';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import test from 'node:test';
import { ratedReplies } from '../profiles/remember-ratings.mjs';
import { repeatNote } from '../profiles/rejection.mjs';
import { terminalPrompt } from '../profiles/session.mjs';
import { estimate } from '../profiles/tracker.mjs';

const usage = { input: 4, output: 7, cacheRead: 20, cacheWrite: 8, extraCost: 0.01 };
const charge = estimate(usage);
const fresh = { text: 'private reply', reused: false, usage };
const hit = { text: fresh.text, reused: true, usage: null };

function setup(lines, replies = []) {
  const log = [], prompts = [], events = [];
  const run = () => ratedReplies({
    lines,
    log: line => log.push(line),
    prompt: line => prompts.push(line),
    clear: () => events.push('clear'),
    async ask(request, { retry }) {
      const index = events.push([request, retry]);
      const value = replies.shift() ?? fresh;
      if (value instanceof Error) throw value;
      return {
        keep() { events.push('keep ' + index); return true; },
        forget() { events.push('forget ' + index); },
        ...value,
      };
    },
  });
  return { run, log, prompts, events };
}

test('only /keep saves, every replay needs a rating and all real charges count', async () => {
  const task = '  private task ';
  const { run, log, prompts, events } = setup([
    '/keep', '/retry', '/pass', '/fail', '', task, ' /keep ', task, 'private extra', '/pass',
    task, '/fail', task, '/pass', '/exit', task,
  ], [fresh, hit, hit, fresh]);
  const result = await run();
  assert.deepEqual(events, [[task, false], 'keep 1', [task, false], [task, false], 'forget 4', [task, false], 'clear']);
  assert.deepEqual(result, { tasks: 4, attempts: 4, calls: 2, reused: 2, first: 3, passed: 3, unrated: 0,
    spend: charge * 2, costPerSuccess: charge * 2 / 3 });
  assert.match(log.join('\n'), /No new request sent/);
  assert.doesNotMatch(JSON.stringify([log, prompts, result]), /private/);
});

test('a retry evicts first, preserves the exact request and cannot regain first-pass credit', async () => {
  const { run, log, events } = setup([' Q ', '/keep', ' Q ', '/retry', '/retry', '/keep', ' Q ', '/pass'],
    [fresh, hit, fresh, fresh, hit]);
  assert.deepEqual(await run(), { tasks: 3, attempts: 5, calls: 3, reused: 2, first: 2, passed: 3, unrated: 0,
    spend: charge * 3, costPerSuccess: charge * 3 / 3 });
  assert.deepEqual(events, [[' Q ', false], 'keep 1', [' Q ', false], 'forget 3', [' Q ', true],
    'forget 5', [' Q ', true], 'keep 7', [' Q ', false], 'clear']);
  assert.equal(log.filter(t => t === repeatNote).length, 1);
});

test('clearing the session revokes pending save rights without discarding the rating', async () => {
  const { run, log, events } = setup(['/forget', 'A', '/forget', '/keep', 'B', '/keep', 'C', '/forget', '/retry', '/keep'],
    [fresh, { ...fresh, keep: () => false }, fresh, fresh]);
  const totals = await run();
  assert.equal(totals.passed, 3);
  assert.equal(totals.first, 2);
  assert.deepEqual(events, ['clear', ['A', false], 'clear', ['B', false], ['C', false], 'clear', ['C', true], 'keep 7', 'clear']);
  assert.equal(log.filter(t => t.includes('was not saved')).length, 2);
});

test('pending and unpriced replies leave cost per success undefined', async () => {
  const pending = setup(['Q', '/keep', 'Q', '/exit'], [fresh, hit]);
  assert.deepEqual(await pending.run(), { tasks: 2, attempts: 2, calls: 1, reused: 1, first: 1, passed: 1,
    unrated: 1, spend: charge, costPerSuccess: null });
  const retry = setup(['Q', '/retry']);
  assert.equal((await retry.run()).costPerSuccess, null);
  assert.match(retry.log.at(-2), /first pass 0\/1 · eventual pass unrated/);
  for (const unpriced of [null, undefined, {}, { ...usage, output: 0 }]) {
    const x = setup(['A', '/pass', 'B', '/pass'], [{ ...fresh, usage: unpriced }, fresh]);
    assert.deepEqual(await x.run(), { tasks: 2, attempts: 2, calls: 2, reused: 0, first: 2, passed: 2,
      unrated: 0, spend: null, costPerSuccess: null });
  }
  assert.equal((await setup(['Q', '/fail']).run()).costPerSuccess, null);
});

test('an inconsistent replay or client failure never becomes a free answer and always clears the store', async () => {
  for (const reply of [{ ...hit, reused: 'true' }, { ...hit, usage }, { ...hit, usage: undefined },
    { ...hit, text: ' ' }, { ...hit, keep: undefined }, new Error('private client error')]) {
    const x = setup(['private task', '/keep', 'private task', '/pass'], [fresh, reply]);
    await assert.rejects(x.run(), /Invalid|client error/);
    assert.equal(x.events.at(-1), 'clear');
    assert.match(x.log.at(-2), /attempts 2 · calls 2 · reused 0/);
    assert.match(x.log.at(-1), /total unavailable · per success unavailable/);
    assert.doesNotMatch(x.log.join('\n'), /private/);
  }
  const x = setup(['A', '/retry', '/pass'], [fresh, hit]);
  await assert.rejects(x.run(), /Invalid replay/);
  assert.deepEqual(x.events, [['A', false], 'forget 1', ['A', true], 'clear']);
});

test('an answer can be rated from queued input after the terminal closes', async () => {
  const lines = createInterface({ input: Readable.from(['Q\n/keep\nQ\n/pass\n/exit\n']), historySize: 0 });
  const closed = new Promise(resolve => lines.once('close', resolve));
  let saved = false, cleared = false;
  const result = await ratedReplies({
    lines, log() {}, prompt: terminalPrompt(lines), clear() { cleared = true; },
    async ask() {
      await closed;
      return { ...(saved ? hit : fresh), forget() {}, keep() { saved = true; return true; } };
    },
  });
  assert.equal(cleared, true);
  assert.equal(result.reused, 1);
  assert.equal(result.passed, 2);
});
