import assert from 'node:assert/strict';
import test from 'node:test';
import { protocol } from '../eval/agent/combined-checks/run.mjs';
import { account, assess, compare, report, verify } from '../eval/agent/combined-checks/report.mjs';

const study = await protocol();
const { plan, blocks, planSha256 } = study;
const call = input => ({ input, output: 10, cacheRead: 0, cacheWrite: 0, extraCost: 0 });
const save = at => ({ tool: 'write_file', ok: true, at, bytes: 6 });
const check = (at, passes, via) => ({
  tool: 'check', ok: passes === 9, extra: true, passes, at, received: true, receivedAt: at + 1,
  ...(via ? { via, bytes: 0 } : { bytes: 300 }),
});

function ledger() {
  const rows = blocks.flatMap(({ agent, arm, repeat, schedule }) => schedule.map(({ id }) => {
    const manual = arm === 'baseline';
    const tools = arm === 'both'
      ? [{ tool: 'read_file', ok: true, at: 1, bytes: 200 }, check(1, 7, 'read')]
      : [check(1, 7)];
    if (manual) tools.push(save(2), check(3, 9));
    else tools.push({ ...save(2), bytes: Buffer.byteLength('Saved.\nProject tests on this save passed (9/9).') },
      check(2, 9, 'save'));
    const calls = Array.from({ length: manual ? 4 : 3 }, () => call(manual ? 160 : 60));
    return { id, agent, arm, repeat, calls, tools, working: true, status: 'complete', problem: null };
  }));
  return { hash: planSha256, rows };
}

test('an initial failure must inform the first proposed edit, even a rejected one', () => {
  const row = ledger().rows[0];
  assert.ok(assess(row).required && assess(row).success);
  const rejected = { ...save(1), ok: false };
  for (const tools of [[rejected, ...row.tools], [check(1, 7), rejected, ...row.tools.slice(1)]]) {
    const result = assess({ ...row, tools });
    assert.ok(result.saved && result.after && !result.before && !result.first);
  }
  const stale = [...row.tools, save(4)];
  assert.equal(assess({ ...row, tools: stale }).after, false);
  stale.push({ ...check(5, 9), received: false, receivedAt: null });
  assert.equal(assess({ ...row, tools: stale }).success, false);
  for (const status of ['exit', 'limit', 'unmetered']) assert.equal(assess({ ...row, status }).first, false);
});

test('failed automatic checks count as work but supply no evidence to the model', () => {
  const data = ledger();
  const row = data.rows.find(t => t.arm === 'save');
  row.tools = [check(1, 7), save(2), { tool: 'check', at: 2, ok: false, bytes: 0,
    extra: true, via: 'save', hiddenPasses: 6 }];
  row.working = false;
  const [attempt] = verify(study, data).filter(t => t.arm === 'save');
  const a = account([attempt], plan.rates);
  assert.deepEqual([a.tests, a.automatic, a.hidden, a.received, a.shown, a.success], [2, 1, 1, 1, 0, 0]);
  assert.equal(a.spend, 300 / 1e6);
  assert.equal(a.perSuccess, null);
  row.tools.at(-1).received = true;
  assert.throws(() => verify(study, data));
});

test('public evidence excludes free text, mismatched schedules and impossible reports', () => {
  for (const mutate of [
    r => r[0].answer = 'draft', r => r[0].tools[0].path = 'source.js',
    r => r[0].calls[0].prompt = 'request', r => r[0].repeat = 2,
    r => r[0].tools[0].receivedAt = 1, r => r[0].tools[0].passes = 6,
    r => r.find(t => t.arm === 'save').tools.pop(),
    r => r.find(t => t.arm === 'both').tools[1].at = 2,
  ]) {
    const data = ledger();
    mutate(data.rows);
    assert.throws(() => verify(study, data));
  }
});

test('a missing charge retains known spend, resets the cache and invalidates only affected comparisons', () => {
  const data = ledger();
  const i = data.rows.findIndex(t => t.arm === 'save');
  const affected = data.rows[i];
  Object.assign(affected, { status: 'unmetered', problem: 'no-final', calls: [call(60)], tools: [], working: false });
  const next = data.rows[i + 1].calls[0];
  next.cacheRead = 10;
  assert.throws(() => verify(study, data));
  next.cacheRead = 0;
  const attempts = verify(study, data);
  const a = account([attempts[i]], plan.rates);
  assert.deepEqual([a.knownSpend, a.spend, a.perSuccess], [100 / 1e6, null, null]);
  for (const row of report(plan, attempts).rows) {
    const interrupted = row.agent === affected.agent && [row.left, row.right].includes('save') &&
      (!row.repeat || row.repeat === affected.repeat);
    assert.equal(row.interrupted, interrupted);
    for (const price of [row.primary, row.standard]) assert.equal(price.savings === null, interrupted);
  }
});

test('matched losses disqualify a cheaper setup even when total passes hold', () => {
  const data = ledger();
  const group = () => verify(study, data).filter(t => t.agent === 'codex' && t.repeat === 1);
  const score = () => compare(group(), plan.rates, 'baseline', 'save');
  assert.ok(score().meets);
  const [original, other] = data.rows;
  const active = data.rows.find(t => t.arm === 'save' && t.id === original.id);
  other.working = false;
  active.working = false;
  let result = score();
  assert.deepEqual([result.lost, result.gained, result.lostWorking, result.gainedWorking], [1, 1, 1, 1]);
  assert.ok(result.savings > .5 && !result.meets);
  Object.assign(original.tools.at(-1), { received: false, receivedAt: null });
  result = score();
  assert.ok(result.gained && !result.lost && result.lostWorking && !result.meets);
});

test('paired reporting distinguishes both prices, repeat disagreement and zero successes', () => {
  const data = ledger();
  const before = () => report(plan, verify(study, data)).rows.filter(t =>
    t.agent === 'codex' && t.left === 'baseline' && t.right === 'both' && t.filter === 'all');
  assert.ok(before().every(t => t.qualified));
  const second = data.rows.filter(t => t.agent === 'codex' && t.arm === 'both' && t.repeat === 2);
  for (const t of second) t.calls[1].cacheRead = 300;
  const round = before().find(t => t.repeat === 2);
  assert.ok(round.primary.meets && !round.standard.meets && !round.qualified);
  const pooled = before().find(t => !t.repeat);
  assert.ok(pooled.standard.meets && !pooled.qualified && pooled.inconclusive);
  for (const t of second) t.working = false;
  const failed = before().find(t => t.repeat === 2);
  assert.ok(failed.inconclusive && !failed.qualified);
  assert.equal(failed.primary.savings, null);
});
