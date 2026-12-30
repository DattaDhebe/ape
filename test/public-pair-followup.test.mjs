import test from 'node:test';
import assert from 'node:assert/strict';
import { protocol } from '../eval/agent/public-pair/run.mjs';
import { guarded,prefix } from '../eval/agent/public-pair/followup.mjs';

const study = await protocol();
const charge = {input:11,cacheRead:0,cacheWrite:0,output:12,extraCost:0};
const raw = rows => rows.map(t => JSON.stringify(t)+'\n').join('');

test('only the precise interrupted prefix is readable and charged once', () => {
  const {agent,arm,repeat} = study.blocks[3];
  const rows = [{planSha256:study.planSha256,agent,arm,repeat},{start:'pair-01'},
    ...Array(8).fill({charge}),{id:'pair-01',status:'limit',answer:'',tools:[]},
    {start:'pair-02'},...Array(4).fill({charge})];
  const starts = prefix(study,raw(rows));
  assert.deepEqual(starts.map(t => [t.status,t.calls.length]),[['limit',8],['unmetered',4]]);
  assert.equal(starts[1].problem,'no-final');
  for (const bad of [rows.slice(0,-1),rows.concat({start:'pair-03'}),rows.with(11,{start:'pair-03'}),
    rows.with(12,{charge:{...charge,answer:'private'}}),rows.with(10,{...rows[10],status:'complete'})]) {
    assert.throws(() => prefix(study,raw(bad)));
  }
});

test('a rejection never repeats the attempt and invalidates the price only after a charge', async () => {
  const charges = [];
  const options = {plan:study.plan,item:{id:'pair-03'},onCharge:c => charges.push(c)};
  const error = new Error('Unexpected client settings.');
  error.stack = 'at receive (workspace/bridge.mjs:38:65)';
  await assert.rejects(guarded(options,async () => { throw error; }));
  const outcome = await guarded(options,async handler => { await handler.onCharge(charge); throw error; });
  assert.deepEqual(outcome,{id:'pair-03',status:'unmetered',problem:'no-final',calls:[charge]});
  assert.deepEqual(charges,[charge]);
  await assert.rejects(guarded(options,async handler => {
    await handler.onCharge(charge);
    throw new Error('Other failure');
  }),/Other failure/);
  assert.equal(charges.length,2);
});
