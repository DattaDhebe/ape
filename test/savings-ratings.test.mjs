import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { published } from '../eval/agent/installed/evidence.mjs';
import { source } from '../eval/agent/installed/protocol.mjs';
import view from '../docs/savings/app.js';
import { trackedSession } from '../profiles/tracker.mjs';
import { ratedReplies } from '../profiles/remember-ratings.mjs';
import { history } from '../savings/history.mjs';
import { meter, ratedMeter, reuseMeter } from '../savings/meter.mjs';
import { summarize } from '../savings/periods.mjs';

const usage = { input: 500, output: 125, cacheRead: 750, cacheWrite: 100, extraCost: 0.01 };
const price = 0.0112;
const monday = new Date(2027, 1, 1).getTime();
const noop = () => {};

function setup(t, reuse = false) {
  const home = mkdtempSync(join(tmpdir(), 'ape-ratings-'));
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 3 }));
  const cwd = join(home, 'private-project');
  mkdirSync(cwd);
  const storage = history({ home, cwd });
  storage.configure(true);
  const events = () => {
    const parent = join(home, '.ape', 'savings-v1');
    const raw = readFileSync(join(parent, readdirSync(parent)[0], 'events.jsonl'), 'utf8');
    assert.doesNotMatch(raw, /private|request|answer|reply|prompt|secret|reused|key/i);
    return raw.trim().split('\n').map(line => JSON.parse(line));
  };
  const output = [];
  const session = randomUUID();
  const options = { storage, session, log: text => output.push(text), now: () => monday };
  const live = ratedMeter(meter(options), { reuse });
  const report = () => {
    const data = storage.report(session, monday);
    assert.ok(view.valid(data));
    return data.periods.session;
  };
  return { live, report, events, storage, output };
}

test('ordinary tracking prices every attempt and counts only explicit terminal ratings', async t => {
  const { live, report, events, output, storage } = setup(t);
  const lines = ['/pass', 'private', '/keep', '/retry', 'private', '/retry', '/pass', '/fail',
    'private', '/fail', 'private', '/pass', '/exit'];
  const total = await trackedSession({ lines: live.lines(lines), prompt: noop, log: noop,
    ask: async () => {
      live.record('usage', { ...usage, prompt: 'private', answer: 'secret' });
      assert.equal(report().quality.costPerSuccess, null);
      return { ...usage, delivered: 'private' };
    } });
  const row = report();
  assert.deepEqual(row.quality, { tasks: 3, attempts: 5, first: 1, passed: 2, pending: 0, replays: 0,
    rejected: 0, unknown: 0, spend: 0.056, costPerSuccess: 0.028,
    fullInputSpend: 0.05925, fullInputPerSuccess: 0.029625, freshInput: 2500 });
  assert.equal(row.spend, row.quality.spend);
  assert.equal(row.events, 5);
  assert.equal(row.calls, total.attempts);
  assert.equal(total.costPerSuccess, row.quality.costPerSuccess);
  assert.deepEqual(events().map(e => e.kind), ['usage','retry','usage','retry','usage','pass','usage','fail','usage','pass']);
  assert.match(output.at(-1), /first try 1\/3 · eventual 2\/3 · per success \$0.02800000/);
  assert.match(output.at(-1), /per success at full input price \$0.02962500/);
  storage.configure(true, { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });
  assert.equal(report().quality.costPerSuccess, 0.025); // five extra fees
  assert.equal(report().quality.fullInputPerSuccess, 0.025);
  assert.doesNotMatch(events().map(e => JSON.stringify(e)).join(''), /fullInput|freshInput/);
});

test('full input prices include failed calls and cache writes, excluding unrelated usage and local skips', () => {
  const rates = { input: 3, output: 5, cacheRead: 0.6, cacheWrite: 12 };
  const u = { input: 100, output: 200, cacheRead: 10, cacheWrite: 500, extraCost: 0.01 };
  const event = { session: 's', at: monday, task: 1, attempt: 1 };
  const paid = { ...event, kind: 'usage', usage: u };
  const pass = { ...event, kind: 'pass' };
  const task = [{ ...paid, at: monday - 1 }, { ...event, kind: 'retry' },
    { ...paid, attempt: 2 }, { ...pass, attempt: 2 }];
  const mixed = [...task, { ...paid, kind: 'reuse', task: 2 }, { ...pass, task: 2 },
    { at: monday, session: 's', kind: 'usage', usage: u }];
  const { session, week, month } = summarize(mixed, { rates, now: monday }).periods;
  assert.equal(session.quality.fullInputSpend, 0.02566);
  assert.equal(session.quality.fullInputPerSuccess, 0.01283);
  assert.ok(session.quality.costPerSuccess > session.quality.fullInputPerSuccess);
  assert.equal(week.quality.fullInputPerSuccess, 0);
  assert.equal(month.quality.fullInputSpend, 0);
  assert.ok(week.spend > 0);
  for (const events of [[paid], [paid, { ...pass, kind: 'fail' }],
    [{ ...paid, kind: 'unknown' }, pass], [...mixed, { ...paid, task: 3 }]]) {
    const q = summarize(events, { rates, now: monday }).periods.session.quality;
    assert.equal(q.fullInputPerSuccess, null);
    assert.equal(q.costPerSuccess, null);
  }
});

test('a rejected replay remains a skip and is never a first-pass success, even after a successful retry', async t => {
  const { live, report, events } = setup(t, true);
  const store = reuseMeter(live);
  let saved = false;
  const client = { async ask(request, { retry }) {
    store.observe(null, 'secret');
    const reused = !retry && saved;
    return { text: 'private', reused, usage: reused ? null : usage,
      keep() { return saved = true; }, forget() { saved = false; } };
  } };
  const totals = await ratedReplies({
    lines: live.lines(['private', '/keep', 'private', '/retry', '/keep', 'private', '/fail', 'private', '/forget', '/pass']),
    clear: () => { saved = false; store.clear(); }, log: noop, prompt: noop,
    ask: (q, opt) => store.ask(client, q, opt),
  });
  const row = report();
  assert.equal(row.events, 5);
  assert.equal(row.skipped, 2);
  assert.equal(row.apeSavings, 0.0024);
  assert.deepEqual(row.quality, { tasks: 4, attempts: 5, first: 2, passed: 3, pending: 0, replays: 2,
    rejected: 2, unknown: 0, spend: 0.0336, costPerSuccess: price,
    fullInputSpend: 0.03555, fullInputPerSuccess: 0.01185, freshInput: 1500 });
  for (const key of ['tasks','attempts','first','passed']) assert.equal(row.quality[key], totals[key]);
  events();
});

test('keep each task together at the first attempt across month, week and session boundaries', () => {
  const e = { at: monday - 1, session: 'one', task: 1, attempt: 1 };
  const other = { at: monday, session: 'other', task: 1, attempt: 1 };
  const events = [
    { ...e, kind: 'usage', usage }, { ...other, kind: 'usage', usage },
    { ...e, kind: 'retry', at: monday }, { ...e, kind: 'usage', usage, at: monday, attempt: 2 },
    { ...other, kind: 'pass' }, { ...e, kind: 'pass', at: monday, attempt: 2 },
    { session: 'one', kind: 'usage', at: monday, usage }, // untracked
  ];
  const { session, week, month } = summarize(events, { now: monday }).periods;
  assert.equal(session.quality.first, 0);
  assert.equal(session.quality.passed, 1);
  assert.equal(session.quality.costPerSuccess, 2 * price);
  assert.equal(week.calls, 3);
  assert.equal(week.quality.tasks, 1);
  assert.equal(week.quality.first, 1);
  assert.equal(week.quality.costPerSuccess, price);
  assert.deepEqual(week.quality, month.quality);
  const orphan = summarize(events.slice(2), { now: monday });
  assert.equal(orphan.periods.week.quality, undefined);
  assert.equal(orphan.periods.week.calls, 2);
});

test('unrated, missing and zero-success outcomes never imply a free correct answer', () => {
  const e = { at: monday, session: 'one', task: 1, attempt: 1 };
  const report = list => summarize(list, { now: monday }).periods.session.quality;
  const ok = [{ ...e, kind: 'usage', usage }, { ...e, kind: 'pass' }];
  const task = { ...e, task: 2 };
  for (const tail of [
    [{ ...task, kind: 'reuse', usage }],
    [{ ...task, kind: 'unknown' }, { ...task, kind: 'pass' }],
    [{ ...task, kind: 'usage', usage: { ...usage, output: 0 } }, { ...task, kind: 'pass' }],
    [{ ...task, kind: 'usage', usage }, { ...task, kind: 'retry' }],
    [{ ...task, kind: 'usage', usage }, { ...task, kind: 'usage', usage, attempt: 3 }, { ...task, kind: 'pass', attempt: 3 }],
  ]) assert.equal(report([...ok, ...tail]).costPerSuccess, null);
  assert.equal(report([ok[0], { ...e, kind: 'fail' }]).costPerSuccess, null);
  assert.equal(report([...ok, ok[1]]).passed, 1);
  assert.equal(report([{ ...e, kind: 'reuse', usage }, ok[1]]).costPerSuccess, 0);
  assert.throws(() => report([{ ...e, task: 'private', kind: 'pass' }]), /task counters/);
});

// An independent check against public, non-interactive benchmark totals.
// Use their exact grade as the simulated rating and charge all real retries.
test('the live calculator reproduces both raw extraction baselines from 107 metered attempts', async () => {
  const ledger = JSON.parse(await source('results.json'));
  const { results } = await published();
  for (const agent of ['codex', 'claude']) {
    const events = [];
    let task = 0;
    for (const block of ledger.blocks.filter(b => b.agent === agent)) {
      for (const trial of block.trials.filter(t => t.id.startsWith('installed-extraction-'))) {
        task++;
        for (const [i, usage] of trial.calls.entries()) {
          const tag = { at: monday, session: agent, task, attempt: i + 1 };
          const kind = i + 1 < trial.calls.length ? 'retry' : usage.raw ? 'pass' : 'fail';
          events.push({ ...tag, kind: 'usage', usage }, { ...tag, kind });
        }
      }
    }
    for (const { retry } of Object.values(results[agent])) {
      const { baseline: expected, rates } = retry;
      const report = summarize(events, { now: monday, rates });
      for (const r of Object.values(report.periods)) {
        const q = r.quality;
        assert.equal(q.tasks, expected.attempts);
        assert.equal(q.attempts, expected.calls);
        assert.equal(q.first, expected.first);
        assert.equal(q.passed, expected.success);
        assert.equal(q.pending + q.unknown + q.rejected + q.replays, 0);
        assert.equal(q.spend, r.spend);
        assert.ok(Math.abs(q.spend - expected.variableCost) < 1e-12);
        assert.ok(Math.abs(q.costPerSuccess - expected.costPerSuccess) < 1e-12);
      }
    }
  }
});
