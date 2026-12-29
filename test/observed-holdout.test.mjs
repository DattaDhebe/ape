import assert from 'node:assert/strict';
import test from 'node:test';
import { published as stopped } from '../eval/agent/observed-failure/stopped.mjs';
import { cold } from '../eval/agent/observed-failure/boot.mjs';
import { design } from '../eval/agent/observed-failure/holdout.mjs';
import { report,verify } from '../eval/agent/observed-failure/report.mjs';

const study = await design();
const original = await stopped();

test('the follow-up includes every unstarted project and no previous attempts', () => {
  assert.equal(study.planSha256,'fcadd010b5ba728e12247194a45d67eb7c8b7c7de2ba412738c41b38be830ac2');
  const { totals,attempts } = original;
  assert.equal(totals.attempts,6);
  assert.equal(totals.first,3);
  assert.equal(totals.tokens,178411);
  assert.equal(totals.perSuccess,null);
  const ids = study.items.map(t => t.id);
  assert.deepEqual([...attempts.map(t => t.id),...ids],original.study.items.map(t => t.id));
  for (const language of ['en','fr','es']) assert.equal(study.items.filter(t => t.language === language).length,2);
  assert.equal(study.blocks.length,8);
  for (const b of study.blocks) assert.deepEqual(b.schedule.map(t => t.id),b.repeat === 1 ? ids : ids.toReversed());
});

test('the stopped, follow-up and original scopes cannot share evidence', () => {
  const rows = study.blocks.flatMap(({agent,arm,repeat,schedule}) => schedule.map(({id}) => ({
    agent,arm,repeat,id,status:'complete',problem:null,working:false,tools:[],
    calls:[{input:100,cacheRead:0,cacheWrite:0,output:1,extraCost:0}],
  })));
  const data = {hash:study.planSha256,rows};
  const attempts = verify(study,data,'holdout');
  assert.equal(attempts.length,48);
  assert.ok(report(study.plan,attempts).rows.every(t => t.inconclusive && !t.qualified));
  assert.throws(() => verify(study,data));
  assert.throws(() => verify(original.study,data,'stopped'));
  assert.throws(() => verify(study,{...data,hash:original.study.planSha256},'holdout'));
  rows[0].id = original.attempts[0].id;
  assert.throws(() => verify(study,data,'holdout'));
});

test('a startup retry cannot replay work that already started', async () => {
  let starts = 0, entered = 0;
  const start = async (plan,run) => {
    if (++starts === 1) throw new Error('startup timeout');
    return run('local');
  };
  const work = async () => { entered++; throw new Error('inference timeout'); };
  await assert.rejects(cold(study.plan,work,start),/inference timeout/);
  assert.equal(starts,2);
  assert.equal(entered,1);
});
