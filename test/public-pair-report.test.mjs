import test from 'node:test';
import assert from 'node:assert/strict';
import { readText } from '../eval/run.mjs';
import { protocol } from '../eval/agent/public-pair/run.mjs';
import { verify,report,published } from '../eval/agent/public-pair/report.mjs';
import { files } from '../scripts/export-combined-checks.mjs';

const study = await protocol();
const read = {tool:'read_file',at:1,ok:true};
const check = {tool:'check',at:2,ok:false,passes:7,bytes:201,extra:true,received:true,receivedAt:3};
const write = {tool:'write_file',at:3,ok:true,bytes:6};
const pass = {...check,at:4,ok:true,passes:9,receivedAt:5};
const call = () => ({input:55,cacheRead:0,cacheWrite:0,output:1,extraCost:0});

test('reproduce all metered calls, interrupted starts and published results from anonymous rows', async () => {
  const data = await published();
  const {attempts,rows} = data;
  assert.equal(attempts.length,96);
  assert.equal(attempts.reduce((n,t) => n+t.calls.length,0),578);
  assert.equal(attempts.filter(t => t.status === 'limit').length,9);
  assert.deepEqual(attempts.filter(t => t.missing).map(t => [t.agent,t.arm,t.id,t.calls.length]),
    [['claude','baseline','pair-02',4]]);
  assert.ok(attempts.every(t => t.first === t.success));
  assert.ok(rows.filter(t => t.agent === 'claude' && t.repeat !== 2).every(t =>
    t.interrupted && t.inconclusive && t.primary.savings === null && t.standard.savings === null));
  assert.ok(rows.every(t => t.repeat || !t.qualified));
  const all = rows.filter(t => t.filter === 'all' && !t.repeat);
  assert.deepEqual(all.map(({agent,arms,primary:{a,b,gained,lost}}) => [agent,a.first,b.first,
    a.tokens,b.tokens,gained,lost,b.shown,arms.pair.pairedCalls]),[
    ['codex',13,10,866890,917958,3,6,13,55],
    ['claude',18,15,449229,466472,0,3,10,35],
  ]);
  const outputs = files(data);
  for (const [path,body] of Object.entries(outputs)) {
    assert.ok(await readText(new URL('../'+path,import.meta.url)) === body,path);
    assert.doesNotMatch(body,/function solve|NaN|Infinity|undefined%|Meets pilot criteria/);
  }
  const markdown = outputs['eval/agent/public-pair/results.md'];
  assert.match(markdown,/38.24% .*Meets this round only/);
  assert.ok(markdown.includes('| Claude Code | All | Both | Manual → Two examples | 18 → 15 of 24 | 0 / 3 | Unknown | — | — | Inconclusive |'));
  assert.ok(markdown.includes('| Codex | Manual | 4 | 3 | 2 | 3 | 0 |'));
  const doc = await readText(new URL('../README.md',import.meta.url));
  for (const r of rows.filter(t => t.filter === 'all' && (t.agent === 'codex' ? !t.repeat : t.repeat === 2))) {
    assert.ok(doc.includes((-100*r.primary.savings).toFixed(2)+'%'));
  }
});

function cases() {
  const rows = study.blocks.flatMap(({agent,arm,repeat,schedule}) => schedule.map(({id}) => {
    const item = study.items.find(t => t.id === id);
    const pair = arm === 'pair' && study.registered.get(id);
    const info = pair ? {pairAt:2,until:5,added:pair.bytes} : {};
    const tools = [{...read,...info,bytes:Buffer.byteLength(item.files[item.file])},check,write,pass];
    return {agent,arm,repeat,id,working:true,problem:null,status:'complete',tools,calls:Array.from({length:5},call)};
  }));
  return {hash:study.planSha256,rows};
}

test('only approved full reads get credit, separately from manual verification', () => {
  const data = cases();
  const scored = verify(study,data);
  assert.equal(scored.filter(t => t.shown).length,36);
  assert.equal(scored.filter(t => t.authorized).length,72);
  assert.equal(scored.filter(t => t.first).length,96);
  const t = data.rows[13];
  assert.equal(t.arm,'pair');
  const enabled = t.tools[0];
  for (const bad of [{at:2},{pairAt:1},{until:6},{until:1},{added:0},{bytes:1},{ok:false},{name:'private'}]) {
    t.tools[0] = {...enabled,...bad};
    assert.throws(() => verify(study,data));
  }
  t.tools = [enabled,check,write];
  assert.equal(verify(study,data)[13].first,false);
  t.tools = [enabled,check,{...write,at:1},pass];
  assert.throws(() => verify(study,data));
  for (const i of [1,12]) {
    const another = cases();
    Object.assign(another.rows[i].tools[0],{pairAt:2,until:5,added:enabled.added});
    assert.throws(() => verify(study,another));
  }
});

test('no successful deliveries make prices undefined and missing usage affects the entire paired block', () => {
  const data = cases();
  data.rows[0] = {...data.rows[0],status:'unmetered',problem:'no-final',working:false,calls:[call()],tools:[]};
  const partial = verify(study,data);
  const total = report(study.plan,partial).rows.find(t => t.agent === 'codex' && !t.repeat && t.filter === 'all');
  assert.equal(total.primary.a.first,23);
  assert.equal(total.primary.a.calls,116);
  assert.equal(total.primary.a.perSuccess,null);
  assert.ok(total.inconclusive && !total.qualified);
  for (const t of data.rows) t.working = false;
  const attempts = verify(study,data);
  const {rows} = report(study.plan,attempts);
  assert.ok(rows.every(r => !r.qualified && r.inconclusive && r.primary.savings === null));
  const output = files({study,attempts,rows});
  const csv = output['docs/reporter/public-pair.csv'].trim().split('\n');
  assert.equal(csv.length,97);
  const columns = csv[0].split(',');
  for (const name of ['pairedCalls','estimated','beforeWrite']) assert.equal(csv[1].split(',')[columns.indexOf(name)],'');
  assert.ok(columns.includes('authorized') && columns.includes('pairAt'));
  assert.doesNotMatch(csv.join('\n'),/function solve|[\\/]|NaN|Infinity/);
  assert.match(output['eval/agent/public-pair/results.md'],/12 projects/);
  assert.doesNotMatch(output['eval/agent/public-pair/results.md'],/automatic runs after saves|omit-01|six projects|6 projects/);
});
