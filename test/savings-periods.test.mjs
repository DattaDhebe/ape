import assert from 'node:assert/strict';
import test from 'node:test';
import { summarize } from '../savings/periods.mjs';

// Construct wall-clock dates in the test runner's own time zone.
const monday = new Date(2026, 11, 28).getTime();
const january = new Date(2027, 0, 1).getTime();
const sunday = new Date(2027, 0, 3, 14, 30).getTime();
const rates = { input: 1, output: 4, cacheRead: 0.1, cacheWrite: 1.25 };
const measured = { input: 1200, output: 400, cacheRead: 2000, cacheWrite: 80, extraCost: 0.03125 };
const reference = { input: 1000, output: 200, cacheRead: 1000, cacheWrite: 80, extraCost: 0.75 };
function close(actual, expected) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) < 1e-10, actual + ' vs ' + expected);
}

test('Sunday includes Monday midnight across the year boundary, January starts on the first', () => {
  const events = [
    { at: sunday, session: 'latest', kind: 'usage', usage: measured },
    { at: monday - 1, session: 'latest', kind: 'local' },
    { at: january, session: 'other', kind: 'reuse', usage: reference },
    { at: sunday + 1, session: 'future', kind: 'unknown' },
    { at: monday, session: 'other', kind: 'local' },
    { at: january - 1, session: 'other', kind: 'usage', usage: measured },
  ];
  const report = summarize(events, { now: sunday });
  assert.equal(report.version, 1);
  assert.equal(report.updated, new Date(sunday).toISOString());
  assert.equal(report.enabled, true);
  assert.deepEqual(report.rates, rates);
  const { session, week, month } = report.periods;
  assert.deepEqual([week.from, week.to, week.events, week.calls, week.skipped],
    ['2026-12-28', '2027-01-03', 4, 2, 2]);
  assert.deepEqual([month.from, month.to, month.events, month.calls, month.skipped],
    ['2027-01-01', '2027-01-03', 2, 1, 1]);
  assert.equal(session.from, '2026-12-27');
  assert.deepEqual([session.events, session.calls, session.skipped, session.compared], [2, 1, 1, 0]);
  assert.equal(session.tokenSavings, null);
  assert.equal(session.apeSavings, null);
  const selected = summarize(events, { now: sunday, session: 'other' }).periods;
  assert.deepEqual(selected.week, week);
  assert.deepEqual(selected.month, month);
  assert.equal(selected.session.from, '2026-12-28');
  assert.deepEqual([selected.session.events, selected.session.calls, selected.session.skipped,
    selected.session.compared], [3, 1, 2, 1]);
  assert.equal(summarize(events, { now: sunday, session: 'missing' }).periods.session.events, 0);
});

test('local week boundaries survive a short or long Sunday at a clock change', () => {
  // In New York the two Sundays below have 23 and 25 hours respectively.
  for (const [month, day, first] of [[2, 14, '2027-03-08'], [10, 7, '2027-11-01']]) {
    const start = new Date(2027, month, day - 6).getTime();
    const now = new Date(2027, month, day, 23, 59).getTime();
    const entries = [start - 1, start, now].map(at => ({ at, session: 'test', kind: 'local' }));
    const { week } = summarize(entries, { now }).periods;
    assert.equal(week.from, first);
    assert.equal(week.events, 2);
  }
});

test('a new Monday resets the week and retains the earlier days of the month', () => {
  const now = new Date(2027, 0, 4).getTime();
  const events = [
    { at: now - 1, session: 'same', kind: 'local' },
    { at: now, session: 'same', kind: 'reuse', usage: reference },
    { at: now + 1, session: 'same', kind: 'usage', usage: measured },
  ];
  const { week, session, month } = summarize(events, { now }).periods;
  assert.deepEqual([week.from, week.to, week.events, week.compared], ['2027-01-04', '2027-01-04', 1, 1]);
  assert.deepEqual([month.events, session.events, month.calls, session.calls], [2, 2, 0, 0]);
});

test('measured spend, cache discount and APE reuse use distinct charges, even with gaps', () => {
  const events = [
    { at: january, session: 'one', kind: 'usage', usage: measured },
    { at: january + 1, session: 'one', kind: 'local' },
    { at: january + 2, session: 'one', kind: 'reuse', usage: reference },
    { at: january + 3, session: 'one', kind: 'unknown' },
    { at: january + 4, session: 'one', kind: 'reuse', usage: reference },
  ];
  for (const row of Object.values(summarize(events, { now: sunday }).periods)) {
    assert.equal(row.events, 5);
    assert.equal(row.unknown, 1);
    assert.equal(row.calls, 1);
    assert.equal(row.tokens, 3680);
    assert.equal(row.skipped, 3);
    assert.equal(row.compared, 2);
    assert.equal(row.tokenSavings, 4560);
    close(row.spend, 0.03435); // $0.0031 in tokens plus the actual $0.03125 fee.
    close(row.cacheSavings, 0.00178);
    close(row.apeSavings, 0.004); // Two $0.002 comparisons. No repeat of the original fee.
  }
});

test('a matched call at zero rates shows measured zeros rather than missing comparisons', () => {
  const rates = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  const entries = [{ at: january, session: 'one', kind: 'reuse', usage: reference }];
  const { session } = summarize(entries, { now: sunday, rates }).periods;
  assert.deepEqual([session.compared, session.tokenSavings, session.apeSavings], [1, 2280, 0]);
  assert.deepEqual([session.calls, session.spend, session.cacheSavings], [0, 0, 0]);
});

test('custom prices preserve a net cache write premium as negative savings', () => {
  const prices = { input: 2, output: 5, cacheRead: 0.5, cacheWrite: 4 };
  const usage = { input: 200, output: 50, cacheRead: 20, cacheWrite: 600, extraCost: 0 };
  const report = summarize([
    { at: january, session: 'one', kind: 'usage', usage },
    { at: january + 1, session: 'one', kind: 'reuse', usage },
  ], { now: sunday, rates: prices });
  assert.deepEqual(report.rates, prices);
  const { month } = report.periods;
  assert.equal(month.tokens, 870);
  assert.equal(month.tokenSavings, 870);
  close(month.spend, 0.00306);
  close(month.cacheSavings, -0.00117);
  close(month.apeSavings, 0.00306);
});

test('empty periods and unpriced local replies never imply a measured saving', () => {
  const empty = summarize([], { now: sunday, enabled: false });
  assert.equal(empty.enabled, false);
  for (const row of Object.values(empty.periods)) {
    for (const field of ['events', 'calls', 'tokens', 'spend', 'cacheSavings', 'unknown', 'skipped', 'compared']) {
      assert.equal(row[field], 0, field);
    }
    assert.equal(row.tokenSavings, null);
    assert.equal(row.apeSavings, null);
  }
  const entries = [{ at: sunday, session: 'one', kind: 'local' }, { at: sunday, session: 'one', kind: 'unknown' }];
  const { week } = summarize(entries, { now: sunday }).periods;
  assert.deepEqual([week.unknown, week.skipped, week.compared, week.tokens, week.spend], [1, 1, 0, 0, 0]);
  assert.equal(week.tokenSavings, null);
  assert.equal(week.apeSavings, null);
});
