import assert from 'node:assert/strict';
import test from 'node:test';
import { display, meter, reuseMeter } from '../savings/meter.mjs';
import { summarize } from '../savings/periods.mjs';

const now = new Date(2027, 0, 10, 12).getTime();
const rates = { input: 2, output: 5, cacheRead: 0.5, cacheWrite: 4 };
const usage = { input: 1500, output: 100, cacheRead: 300, cacheWrite: 100, extraCost: 0.25 };

test('latest selects one turn from the requested session and ignores ratings, future events and IDs', () => {
  const tag = { session: 'private-a', at: now - 1, task: 1, attempt: 1 };
  const records = [
    { ...tag, kind: 'usage', usage },
    { ...tag, task: 2, kind: 'reuse', usage: { ...usage, text: 'private answer' } },
    { at: now, session: 'private-b', kind: 'usage', usage },
    { ...tag, at: now, task: 2, kind: 'pass' },
    { ...tag, at: now + 1, task: 3, kind: 'unknown' },
  ];
  const personal = summarize(records, { now, rates, session: tag.session });
  assert.deepEqual(personal.latest, {
    from: '2027-01-10', to: '2027-01-10', events: 1, calls: 0, tokens: 0, spend: 0,
    unknown: 0, cacheSavings: 0, skipped: 1, compared: 1, tokenSavings: 2000, apeSavings: 0.00405,
  });
  assert.doesNotMatch(JSON.stringify(personal), /private/);
  const dashboard = summarize(records, { now, rates });
  assert.deepEqual(dashboard.latest, dashboard.periods.session);
  assert.equal(dashboard.latest.spend, 0.25405);
  assert.equal(dashboard.latest.apeSavings, null);
  assert.equal(dashboard.latest.tokenSavings, null);
  assert.equal('latest' in summarize(records, { now, session: 'missing' }), false);
  assert.equal('latest' in summarize([], { now }), false);
  assert.equal('latest' in summarize([{ ...tag, kind: 'pass' }], { now }), false);
});

test('one replay shows its own estimate alongside distinct session, week and month totals', () => {
  const records = [3, 4].map(day => ({ session: 'earlier', kind: 'reuse', usage,
    at: new Date(2027, 0, day).getTime() }));
  const storage = {
    config: () => ({ enabled: true, rates }),
    append: event => records.push(event),
    report: session => summarize(records, { now, rates, session }),
  };
  const lines = [];
  const live = meter({ storage, session: 'current', now: () => now, log: line => lines.push(line) });
  live.record('usage', usage);
  live.record('reuse', usage);
  const task = { task: 1, attempt: 1 };
  live.record('reuse', usage, task);
  const output = lines.at(-1);
  assert.match(output, /estimated USD at project rates/);
  assert.match(output, /This turn .*2,000 tokens saved · \$0\.00405000 avoided/);
  assert.match(output, /This session .*4,000 tokens saved · \$0\.00810000 avoided/);
  assert.match(output, /This week .*6,000 tokens saved · \$0\.01215000 avoided/);
  assert.match(output, /This month .*8,000 tokens saved · \$0\.01620000 avoided/);
  assert.match(output, /Session use .*\$0\.25405000 spent · cache discount \$0\.00025000/);
  const result = live.record('fail', null, task);
  assert.equal(result.latest.compared, 1);
  assert.match(lines.at(-1), /project rates .*1 rejected replay/);
  assert.doesNotMatch(lines.at(-1), /This turn|tokens saved|avoided/);
  assert.match(display(result, { latest: true }), /Latest turn .*2,000 tokens saved/);
  live.record('usage', usage);
  assert.match(lines.at(-1), /This turn .*2,000 tokens used · \$0\.25405000 spent/);
  assert.doesNotMatch(lines.at(-1), /This turn .*saved/);
});

test('a missing match or usage gap never borrows another turn’s savings', async () => {
  const lines = [];
  const storage = { config: () => ({ enabled: false, rates }) };
  const live = meter({ storage, now: () => now, log: line => lines.push(line) });
  const store = reuseMeter(live);
  const ask = (key, reused) => store.ask({ async ask() {
    store.observe(null, key);
    return { text: 'private answer', usage: reused ? null : usage, reused, keep: () => true };
  } }, 'private request');
  (await ask('private-key', false)).keep();
  await ask('private-key', true);
  assert.match(lines.at(-1), /This turn .*2,000 tokens saved/);
  await ask('private-other', true);
  assert.match(lines.at(-1), /This turn .*savings unknown/);
  assert.match(lines.at(-1), /This session .*1 matched skip · 1 local without a match/);
  const receipt = live.record('reuse', null).latest;
  assert.equal(receipt.skipped, 1);
  assert.equal(receipt.compared, 0);
  assert.equal(receipt.apeSavings, null);
  const gap = live.record('unknown').latest;
  assert.equal(gap.unknown, 1);
  assert.equal(gap.tokenSavings, null);
  assert.match(lines.at(-1), /partial, 1 usage gap/);
  assert.match(lines.at(-1), /This turn .*usage missing/);
  assert.doesNotMatch(lines.join('\n'), /private|This week|This month/);
  assert.equal(lines.filter(line => line.includes('History off')).length, 1);
});

test('a real match at zero rates remains distinct from an unpriced local answer', () => {
  const local = { session: 'one', at: now, kind: 'local' };
  const zero = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  const render = event => display(summarize([event], { now, rates: zero }));
  assert.match(render(local), /This week.*savings unknown.*1 local/);
  assert.doesNotMatch(render(local), /tokens saved|avoided/);
  assert.match(render({ ...local, kind: 'reuse', usage }), /This turn .*2,000 tokens saved · \$0\.00000000 avoided/);
});
