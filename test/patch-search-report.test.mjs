import assert from 'node:assert/strict';
import test from 'node:test';
import { assess, account, compare, report, verify } from '../eval/agent/patch-search/report.mjs';
import { protocol } from '../eval/agent/patch-search/run.mjs';
import { source } from '../eval/agent/patch-search/screen.mjs';
import { build } from '../scripts/export-patch-search.mjs';

const study = await protocol();
const { plan } = study;
const screening = JSON.parse(await source('fresh-screen.json'));
const call = (input = 100, cacheRead = 0) => ({ input, cacheRead, cacheWrite:0, output:10, extraCost:0 });
const blank = () => ({ hash:study.planSha256, rows:study.blocks.flatMap(({ agent, arm, repeat, schedule }) =>
  schedule.map(({ id }) => ({ id, agent, arm, repeat, status:'complete', problem:null,
    calls:[call()], tools:[], working:false, exact:false }))) });
const check = (at, passes) => ({ tool:'check', ok:passes === 9, bytes:40, at, passes,
  extra:true, received:true, receivedAt:at+1 });
const save = at => ({ tool:'write_file', ok:true, bytes:6, at });
function valid() {
  const data = blank();
  for (const t of data.rows) {
    const active = t.arm === 'optimized';
    const item = study.items.find(x => x.id === t.id);
    const entry = screening.find(x => x.id === t.id);
    t.calls = Array.from({length:4}, () => call(active ? 40 : 140));
    t.working = true;
    const read = { tool:'read_file', at:1, ok:true, source:true, received:true, receivedAt:2,
      bytes:Buffer.byteLength(item.files[item.file]) };
    if (active) {
      read.trial = { probes:entry.probes, hint:entry.both === true, ms:11 };
      if (read.trial.hint) read.bytes += 100;
    }
    t.tools = [read, check(1,7), save(2), check(3,9)];
  }
  return data;
}

test('the agent has to receive a real failure in time and a passing report for the final edit', () => {
  const row = valid().rows[0];
  assert.ok(assess(row).success);
  row.tools[1].receivedAt = 3;
  assert.equal(assess(row).before, false);
  assert.equal(assess(row).success, false);
  row.id = 'patch-02';
  assert.ok(assess(row).success);
  for (const status of ['limit','exit','unmetered']) assert.equal(assess({...row,status}).success,false);
  row.tools.push(save(4));
  assert.equal(assess(row).after, false);
  assert.equal(assess(row).first, false);
  row.tools.push({ ...check(5,9), received:false, receivedAt:null });
  assert.equal(assess(row).first, false);
});

test('audit admits blank lines and rejects inconsistent tool, price, schedule and disclosure fields', () => {
  const data = blank();
  data.rows[0].tools.push({tool:'read_file',at:1,ok:true,bytes:0});
  assert.equal(verify(study,screening,data).length,144);
  for (const mutate of [
    r => r[0].tools[0].tool = 'check', r => r[0].tools[0].ok = false,
    r => r[0].tools[0].path = 'name', r => r[0].answer = 'text',
    r => r[0].calls[0].output = 0, r => r[1].calls[0].extraCost = .1,
    r => r[0].calls[0].cacheRead = 50, r => r[0].calls = [],
    r => r[0].working = true, r => r[0].id = r[1].id, r => r.pop(),
  ]) {
    const copy = structuredClone(data);
    mutate(copy.rows);
    assert.throws(() => verify(study,screening,copy));
  }
  const good = valid();
  const active = good.rows.find(t => t.tools[0].trial?.hint);
  active.tools[0].trial.hint = false;
  assert.throws(() => verify(study,screening,good));
});

test('no verified repairs leaves the price undefined even with known charges', () => {
  const attempts = verify(study,screening,blank());
  const stats = account(attempts,plan.rates);
  assert.equal(stats.spend,144 * 140 / 1e6);
  assert.equal(stats.perSuccess,null);
  const result = report(plan,attempts);
  assert.ok(result.rows.every(t => t.primary.savings === null && !t.standard.meets));
  assert.deepEqual(result.qualified,{codex:false,claude:false});
});

test('missing usage keeps prior charges, requires a cold restart and withholds estimates and tool history', async () => {
  const data = valid();
  const t = data.rows[18];
  Object.assign(t,{status:'unmetered',problem:'no-final',calls:[call()],tools:[],working:false});
  const next = data.rows[19].calls[0];
  next.cacheRead = 10;
  assert.throws(() => verify(study,screening,data));
  next.cacheRead = 0;
  const attempts = verify(study,screening,data);
  const { qualified, rows } = report(plan,attempts);
  assert.deepEqual(qualified,{codex:false,claude:true});
  for (const r of rows) {
    const affected = r.agent === t.agent && r.repeat !== 2;
    assert.equal(r.interrupted,affected);
    if (affected) assert.equal(r.standard.savings,null);
  }
  const { csv, script, markdown } = await build({ study, attempts, qualified, rows });
  const lines = csv.trimEnd().split('\n');
  const header = lines[0].split(',');
  const entry = lines[19].split(',');
  assert.equal(entry[header.indexOf('known_usd')],'0.00014000');
  for (const col of ['search','probes','hint_received','saved','usd','full_usd']) assert.equal(entry[header.indexOf(col)],'');
  assert.match(markdown,/lower bounds/);
  assert.doesNotMatch(script,/NaN|Infinity|undefined/);
});

test('a cheaper setup losing even an unverified working fix fails the paired decision', () => {
  const rows = verify(study,screening,valid());
  const result = report(plan,rows);
  assert.deepEqual(result.qualified,{codex:true,claude:true});
  const group = rows.filter(t => t.agent === 'codex' && t.repeat === 1);
  const original = group.find(t => t.arm === 'baseline');
  const active = group.find(t => t.arm === 'optimized' && t.id === original.id);
  active.working = false;
  for (const t of [original,active,group[1]]) t.first = t.success = false;
  const c = compare(group,plan.rates);
  assert.equal(c.lostWorking,1);
  assert.ok(c.savings > .5 && c.b.first > c.a.first && !c.lost);
  assert.equal(c.meets,false);
  assert.equal(report(plan,rows).qualified.codex,false);
});

test('a provable budget overrun can rule out 30% but incomplete metering cannot prove savings', () => {
  const data = valid();
  const t = data.rows[18];
  Object.assign(t,{status:'unmetered',problem:'tool-json',calls:[call()],tools:[],working:false});
  const pooled = () => report(plan,verify(study,screening,data)).rows.find(r =>
    !r.repeat && r.agent==='codex' && r.language==='all' && r.filter==='all').primary;
  let c = pooled();
  assert.ok(Math.abs(c.budget - .7 * (4 * 180 / 1e6) * 35) < 1e-12);
  assert.ok(!c.overBudget && !c.meets && c.savings === null);
  t.calls = [call(12000)];
  c = pooled();
  assert.ok(c.overBudget && !c.meets && c.savings === null);
  Object.assign(data.rows[0],{status:'unmetered',problem:'no-final',calls:[],tools:[],working:false});
  assert.equal(pooled().budget,null);
});

test('opposing prices or pass counts are visible even below the target, ties are neutral', () => {
  const rows = verify(study,screening,valid());
  const pooled = () => report(plan,rows).rows.find(r => !r.repeat && r.agent==='codex' &&
    r.language==='all' && r.filter==='all').primary;
  for (const t of rows) t.calls = [call(t.arm==='baseline' ? 100 : t.repeat === 1 ? 90 : 110)];
  assert.equal(pooled().inconclusive,true);
  for (const t of rows) if (t.repeat===2) t.calls = [call()];
  assert.equal(pooled().inconclusive,false);
  for (const t of rows) if (t.id==='patch-01' && (t.arm==='baseline') === (t.repeat===1)) {
    t.first = t.success = false;
  }
  assert.equal(pooled().inconclusive,true);
});
