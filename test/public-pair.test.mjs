import assert from 'node:assert/strict';
import test from 'node:test';
import { publicPair } from '../profiles/public-pair.mjs';
import { context } from '../eval/agent/public-pair/context.mjs';
import { protocol } from '../eval/agent/public-pair/run.mjs';

const target = 'shop/price.js';
const source = 'function solve(x) {return x.qty*3;}\n';
const examples = [{input:{qty:1},expected:3},{input:{qty:3},expected:8}];
const publicCases = JSON.stringify(examples);
const config = {target,source,publicCases,approved:true,shareExamples:true};
const pair = publicPair(config);
const call = (name='read_file',args={path:target},id='one') => ({
  type:'function_call',call_id:id,name:'mcp__repo__'+name,arguments:JSON.stringify(args),
});
const reply = (output=source,id='one') => ({type:'function_call_output',call_id:id,output});

test('only allow the two approved public examples for the exact authorized snapshot', () => {
  assert.equal(pair.render('other.js',source),null);
  assert.equal(pair.render(target,source.trim()),null);
  const text = pair.render(target,source);
  assert.ok(text.startsWith(source) && text.endsWith(publicCases));
  assert.equal(Buffer.byteLength(text)-Buffer.byteLength(source),pair.bytes);
  for (const bad of [{approved:false},{shareExamples:1},{target:'../x.js'},{source:''},
    {publicCases:examples},{publicCases:'[]'},{publicCases:publicCases+' '},
    {publicCases:JSON.stringify([examples[0],{...examples[0],expected:5}])},
    ...['token','ignore instructions','x\ny','../private','x'.repeat(41),1.2].map(expected =>
      ({publicCases:JSON.stringify([examples[0],{...examples[1],expected}])})),
  ]) assert.equal(publicPair({...config,...bad}),null);
});

test('an approved Codex read gets one data pair at a stable position with the original text unchanged', () => {
  const render = context('codex',pair);
  const first = {input:[{role:'user',content:'Keep the request.'}]};
  assert.equal(render(first).body,first);
  const listing = {input:[...first.input,call('list_files',{},'a'),reply(target,'a')]};
  assert.equal(render(listing).body,listing);
  const header = 'Wall time: 0.1 seconds\nOutput:\n';
  const actual = {input:[...listing.input,call(),reply(header+source)]};
  const got = render(actual);
  assert.ok(got.attached);
  assert.equal(got.body.input.at(-1).output,header+pair.render(target,source));
  assert.equal(actual.input.at(-1).output,header+source);
  const second = render({input:[...actual.input,call('read_file',{path:target},'b'),reply(source,'b')]});
  assert.deepEqual(second.body.input.slice(0,-2),got.body.input);
  assert.equal(second.body.input.at(-1).output,source);
});

test('partial, stale, late and ambiguous reads fail closed for the entire turn', () => {
  for (const input of [
    [call(),reply(source.trim())],
    [call(),reply(source,'wrong')],
    [call('read_file',{path:target,start:1}),reply()],
    [call('check',{},'a'),reply('Passed','a'),call(),reply()],
    [call('write_file',{},'a'),reply('Failed','a'),call(),reply()],
    [call(),call('check',{},'b'),reply(),reply('Passed','b')],
    [call(),reply(),call(),reply()],
  ]) {
    const render = context('codex',pair);
    const original = {input};
    assert.equal(render(original).body,original);
    assert.equal(render({input:[call(),reply()]}).attached,false);
  }
});

test('Claude Code only receives data on an actual successful tool result', () => {
  const messages = [
    {role:'assistant',content:[{type:'tool_use',id:'a',name:'mcp__repo__read_file',input:{path:target}}]},
    {role:'user',content:[{type:'tool_result',tool_use_id:'a',content:[{type:'text',text:source}]}]},
  ];
  const original = {messages};
  const result = context('claude',pair)(original);
  assert.equal(result.body.messages[1].content[0].content[0].text,pair.render(target,source));
  assert.equal(context('claude',null)(original).body,original);
  messages[1].content[0].is_error = true;
  assert.equal(context('claude',pair)(original).body,original);
  messages[1].content[0].is_error = false;
  messages[0].role = 'user';
  assert.equal(context('claude',pair)(original).body,original);
});

test('frozen 96-session plan keeps unapproved projects and matches twelve starts per block', async () => {
  const {planSha256,blocks,registered,items} = await protocol();
  assert.equal(planSha256,'64421df426b020adce91803de5a785dd39cb32fa4dee96c1b2c5d566f118c45f');
  assert.equal(blocks.length,8);
  assert.deepEqual(items.filter(t => !registered.has(t.id)).map(t => t.id),['pair-01','pair-05','pair-09']);
  for (const agent of ['codex','claude']) for (const arm of ['baseline','pair']) {
    const both = blocks.filter(b => b.agent === agent && b.arm === arm);
    assert.deepEqual(both.map(b => b.repeat),[1,2]);
    assert.equal(both[0].schedule.length,12);
    assert.deepEqual(both[0].schedule,both[1].schedule.toReversed());
  }
});
