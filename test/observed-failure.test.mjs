import test from 'node:test';
import assert from 'node:assert/strict';
import { protocol } from '../eval/agent/observed-failure/run.mjs';
import { verify, report } from '../eval/agent/observed-failure/report.mjs';

const study = await protocol();
const failed = (at,groupedAt = at+1) => ({
  tool:'check',at,passes:7,ok:false,extra:true,received:true,receivedAt:at+1,groupedAt,bytes:152,
});
const write = (at,withLine = false) => ({ tool:'write_file',at,ok:true,bytes:withLine ? 47 : 6 });
const success = (at,auto) => ({ tool:'check',at,passes:9,ok:true,extra:true,received:true,receivedAt:at+1,
  groupedAt:at+1,bytes:auto ? 0 : 317,...(auto ? {via:'save'} : {}) });
const hidden = { tool:'check',at:2,via:'save',ok:false,extra:true,bytes:0,hiddenPasses:7 };
const call = () => ({ input:22,cacheRead:0,cacheWrite:0,output:10,extraCost:0 });

function cases() {
  const rows = study.blocks.flatMap(({ agent,arm,repeat,schedule }) => schedule.map(({ id }) => {
    const active = arm === 'observed';
    const tools = active ? [failed(1),write(2,true),success(2,true)] : [failed(1),write(2),success(3,false)];
    return { id,agent,arm,repeat,tools,status:'complete',problem:null,working:true,
      calls:Array.from({length:active ? 3 : 4},call) };
  }));
  return {hash:study.planSha256, rows};
}

test('first manual check must reach a distinct turn before the first write', () => {
  const record = cases();
  const row = record.rows[12];
  assert.equal(row.arm,'observed');
  const [initial,save,final] = row.tools;
  assert.ok(verify(study,record)[12].enabled);
  for (const tools of [
    [save,final], [failed(2),save,final], [initial,save],
    [{...initial,received:false,receivedAt:null},save,final],
    [{...initial,receivedAt:3},save,final],
    [{...initial,groupedAt:1},save,final],
    [initial,{...save,ok:false},final],
    [initial,save,{...final,receipt:'private'}],
  ]) {
    row.tools = tools;
    assert.throws(() => verify(study,record));
  }
  row.tools = [write(1),success(2,false)];
  assert.equal(verify(study,record)[12].enabled,false);
  assert.equal(verify(study,record)[12].success,false);
});

test('a second identical failure does not erase earlier evidence or turn a hidden failure into a pass', () => {
  const record = cases();
  const row = record.rows[12];
  row.calls = Array.from({length:5},call);
  row.tools = [failed(1,4),write(2),hidden,failed(3),write(4,true),success(4,true)];
  const attempts = verify(study,record);
  assert.equal(attempts[12].first,true);
  assert.equal(attempts[12].grouped,false);
  const summary = report(study.plan,attempts).rows.find(t => t.agent === 'codex' && !t.repeat && t.filter === 'all');
  assert.equal(summary.arms.observed.revisions,1);
  assert.equal(summary.primary.b.hidden,1);
  assert.equal(summary.primary.b.received,49);
  assert.equal(summary.primary.b.attempts,24);
  assert.equal(summary.primary.b.calls,74);
  row.tools[2] = {...hidden,received:true,receivedAt:3};
  assert.throws(() => verify(study,record));
});

test('every session counts, including fallbacks and incomplete work', () => {
  const record = cases();
  record.rows[0].status = 'exit';
  record.rows[13].tools = [write(1),success(2,false)];
  const attempts = verify(study,record);
  assert.equal(attempts[13].enabled,false);
  assert.equal(attempts[13].first,true);
  const {rows} = report(study.plan,attempts);
  assert.equal(rows.length,36);
  const total = rows.find(t => t.agent === 'codex' && !t.repeat && t.filter === 'all');
  assert.equal(total.primary.a.incomplete,1);
  assert.equal(total.primary.a.first,23);
  assert.equal(total.primary.b.first,24);
  assert.equal(total.arms.observed.enabled,23);
  assert.equal(total.primary.a.spend,96*62/1e6);
  record.rows[0].answer = 'private';
  assert.throws(() => verify(study,record));
});

test('opposite cost changes at different cache prices stay inconclusive even when rounds agree', () => {
  const record = cases();
  for (const row of record.rows) if (row.arm === 'observed') row.calls[1].cacheRead = 100;
  const { rows } = report(study.plan,verify(study,record));
  for (const r of rows) {
    assert.ok(r.primary.savings > 0 && r.standard.savings < 0);
    assert.ok(r.inconclusive && !r.qualified);
  }
});
