import test from 'node:test';
import assert from 'node:assert/strict';
import { sha256 } from '../eval/run.mjs';
import { receipts } from '../eval/agent/observed-failure/receipt.mjs';
import { observedFailure } from '../profiles/observed-failure.mjs';

const original = 'a'.repeat(64), saved = 'b'.repeat(64);
const counts = { passed:7, failed:2, skipped:0, cancelled:0, todo:0, total:9 };
const evidence = { original, counts, seen:true, complete:true };
const pass = { ...counts, passed:9, failed:0 };

test('a delivered failure and authorization are independent requirements',async () => {
  let revision = original, calls = 0;
  const setup = { approved:true, total:9, revision:() => revision, check:() => (++calls, pass) };
  for (const [config,proof] of [
    [{ approved:false },evidence],[{ approved:1 },evidence],[{},null],[{},{...evidence,seen:false}],
    [{},{...evidence,complete:false}],[{},{...evidence,original:saved}],[{},{...evidence,counts:pass}],
    [{},{...evidence,counts:{...counts,failed:1,todo:1}}],
    [{},{...evidence,counts:{...counts,log:'not permitted'}}],
  ]) {
    const hook = observedFailure({ ...setup,...config });
    assert.equal(await hook.beforeFirstWrite(proof),false);
    assert.equal(await hook.beforeFirstWrite(evidence),false);
    assert.equal(await hook.afterSave(original),null);
  }
  assert.equal(calls,0);
  const active = observedFailure(setup);
  assert.ok(await active.beforeFirstWrite(evidence));
  revision = saved;
  assert.equal(await active.afterSave(saved),'Project tests on this save passed (9/9).');
  active.close();
  assert.equal(await active.afterSave(saved),null);
  assert.equal(calls,1);
});

test('pending revision checks cannot arm a closed or overlapping turn',async () => {
  for (const close of [false,true]) {
    const pending = Promise.withResolvers();
    const hook = observedFailure({approved:true,total:9,revision:() => pending.promise,check:() => pass});
    const first = hook.beforeFirstWrite(evidence);
    if (close) hook.close();
    else assert.equal(await hook.beforeFirstWrite(evidence),false);
    pending.resolve(original);
    assert.equal(await first,false);
    assert.equal(await hook.afterSave(saved),null);
  }
});

const hash = sha256('7 passed');
const check = at => ({ at, tool:'check', digest:hash, passes:7 });
const stream = id => 'data: '+JSON.stringify({type:'response.output_item.done',
  item:{type:'function_call', namespace:'mcp__repo', name:'check',call_id:id}})+'\n\n';
const reply = (id,output='7 passed') => [
  { type:'function_call',call_id:id,name:'mcp__repo__check' },
  { type:'function_call_output',call_id:id,output },
];

test('identical results straddling an edit keep their own receipt times', () => {
  const r = receipts('codex');
  r.observe({input:[]},1);
  r.release(1,stream('first'));
  assert.deepEqual(r.observe({input:reply('first')},2),[hash]);
  r.release(2,'');
  r.observe({input:reply('first')},3);
  r.release(3,stream('next'));
  assert.deepEqual(r.observe({input:[...reply('first'),...reply('next')]},4),[hash]);
  const marks = r.mark([check(1),check(3)]);
  assert.deepEqual(marks.map(a => a.receivedAt),[2,4]);
  for (const m of marks) assert.ok(!('digest' in m));
});

test('unissued, late, wrong or partially matched results cannot verify a whole batch', () => {
  const r = receipts('codex');
  r.observe({input:[]},1);
  r.release(1,stream('a')+stream('b'));
  r.observe({input:[...reply('a'),...reply('b','wrong'),...reply('unissued')]},2);
  assert.deepEqual(r.mark([check(1),check(1)]).map(a => a.receivedAt),[null,null]);
  r.release(2,stream('c'));
  r.observe({input:[]},3);
  r.release(3,'');
  r.observe({input:reply('c')},4);
  assert.equal(r.mark([check(2)])[0].received,false);
  assert.throws(() => r.release(4,stream('a')),/Ambiguous/);
});

test('Claude tool results must correspond to the released tool and ID', () => {
  const r = receipts('claude');
  r.observe({messages:[]},1);
  const call = { type:'tool_use',name:'mcp__repo__check',id:'a' };
  r.release(1,'data: '+JSON.stringify({type:'content_block_start',content_block:call})+'\n');
  const block = {type:'tool_result',tool_use_id:'a',content:[{type:'text',text:'7 passed'}]};
  assert.deepEqual(r.observe({messages:[{role:'assistant',content:[call]},{role:'user',content:[block]}]},2),[hash]);
  assert.equal(r.mark([check(1)])[0].receivedAt,2);
  assert.throws(() => r.observe({messages:[{role:'assistant',content:[{...call,name:'other'}]}]},3),/Mismatched/);
});
