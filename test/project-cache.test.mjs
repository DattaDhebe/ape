import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { comparison } from '../eval/agent/suite-feedback/views.mjs';
import { publishedResults } from '../eval/agent/suite-feedback/summary.mjs';
import { source } from '../eval/agent/suite-feedback/run.mjs';
import { markdown, measure, published, sessions } from '../eval/agent/project-cache/report.mjs';

const read = async file => (await readFile(new URL('../eval/agent/project-cache/'+file,import.meta.url),'utf8'))
  .replaceAll('\r\n','\n');
const report = await published();
const near = (a,b) => {
  if (a===null || b===null) assert.equal(a,b);
  else assert.ok(Math.abs(a-b)<1e-12, a+' != '+b);
};

test('the public tables reproduce the six project setups and both opening denominators', async () => {
  const { rows, attempts, calls, uses } = report;
  assert.deepEqual([attempts,calls,uses,rows.length],[180,638,200,90]);
  const file = await read('results.md');
  assert.equal(markdown(report),file);
  assert.doesNotMatch(file,/NaN|Infinity|undefined%|\.agent-local|[A-Z]:\\/);
  const overview = await read('README.md');
  const percent = v => (100*v).toFixed(2)+'%';
  for (const r of rows.filter(r => !r.repeat && r.workload==='all')) {
    const name = r.agent === 'codex' ? 'Codex' : 'Claude Code';
    const setup = { baseline:'Original', counts:'Guide', optimized:'Guide + reporter' }[r.arm];
    assert.ok(overview.includes([name,setup,r.first,'$'+r.perSuccess.toFixed(7),
      percent(r.openingCeiling),percent(r.allCeiling)].join(' | ')));
    assert.equal(r.cold,2);
    assert.ok(r.openingCeiling<0.30);
    if (r.arm==='baseline') {
      assert.ok(r.allCeiling<0.30);
      assert.deepEqual([r.warmRead,r.warmInput],r.agent==='codex'?[147056,2690]:[3982,54924]);
    }
  }
});

test('all workload and round views retain original charges, successful tasks and call order', async () => {
  const original = await publishedResults();
  const { blocks } = JSON.parse(await source('evidence.json'));
  const seen = new Set();
  for (const r of report.rows) {
    const { arm,agent,repeat,workload } = r;
    seen.add([arm,agent,repeat,workload].join('/'));
    const config = {
      agent, before:arm, after:arm==='baseline'?'counts':'baseline',
      repeat:repeat || undefined, workload:workload==='all'?undefined:workload,
    };
    const expected = comparison(original,config).before;
    for (const key of ['first','success','attempts','unknown','calls','input','output','cacheRead','cacheWrite']) {
      assert.equal(r[key],expected[key]);
    }
    near(r.spend,expected.knownCost);
    near(r.perSuccess,expected.costPerSuccess);
    near(r.fullPerSuccess,comparison(original,{ ...config,price:'full' }).before.costPerSuccess);
    const group = blocks.filter(b => b.agent===agent && b.arm===arm && (!repeat || b.repeat===repeat));
    let cold=0, opening=0, every=0;
    for (const b of group) for (const [i,t] of b.trials.entries()) {
      if (workload!=='all' && !t.id.startsWith('suite-'+workload+'-')) continue;
      if (i===0) cold++;
      for (const [j,c] of t.calls.entries()) {
        const kept = (c.cacheRead*0.1+c.cacheWrite*1.25+c.output*4)/1e6 + c.extraCost;
        opening += kept + c.input * (i>0 && j===0 ? 0.1 : 1) / 1e6;
        every += kept + c.input*0.1/1e6;
      }
    }
    assert.equal(r.cold,cold);
    near(r.openingCeiling,1-opening/r.spend);
    near(r.allCeiling,1-every/r.spend);
    near(r.openingPerSuccess,r.first ? opening/r.first : null);
    near(r.allPerSuccess,r.first ? every/r.first : null);
  }
  assert.equal(seen.size,90);
});

const keys = new Map([['a','code'],['b','writing']]);
const call = (input,cacheRead=0) => ({input,cacheRead,cacheWrite:100,output:5,extraCost:0.002});
const trial = (id,status,...calls) => ({ id,status,calls,pass:status==='complete' });

test('an unmetered call restarts the next session cold even outside the displayed workload', () => {
  const block = {repeat:1,trials:[
    trial('a','complete',call(100)),
    trial('b','unmetered',call(30,70)),
    trial('a','exit',call(80)),
    trial('a','complete',call(20,60),call(25,500)),
  ]};
  const rows = sessions(block,keys);
  assert.deepEqual(rows.map(t=>t.cold),[true,false,true,false]);
  const incomplete = measure(rows,report.rates);
  assert.equal(incomplete.unknown,1);
  assert.equal(incomplete.calls,5);
  assert.equal(incomplete.input,255);
  for (const key of ['spend','perSuccess','fullPerSuccess','openingCeiling','allCeiling',
    'openingPerSuccess','allPerSuccess']) assert.equal(incomplete[key],null);
  const code = measure(rows.filter(t=>t.workload==='code'),report.rates);
  assert.deepEqual([code.first,code.calls,code.warmInput,code.cold],[2,4,20,2]);
  const fixed = 4*0.002 + (560*0.1 + 400*1.25 + 20*4)/1e6;
  near(code.spend,fixed + 225/1e6);
  near(code.openingPerSuccess,(fixed + (205 + 20*0.1)/1e6)/2);
  near(code.allPerSuccess,(fixed + 225*0.1/1e6)/2);
  block.trials[2].calls[0].cacheRead=1;
  assert.throws(()=>sessions(block,keys));
});

test('zero successes, no read discount and zero spend retain separate meanings', () => {
  const rows = sessions({ repeat:2,trials:[trial('a','limit',call(80)),trial('b','exit',call(60))] },keys);
  const failed = measure(rows,report.rates);
  assert.ok(failed.spend>0 && failed.openingCeiling>0 && failed.allCeiling>failed.openingCeiling);
  for (const field of ['perSuccess','openingPerSuccess','allPerSuccess','fullPerSuccess']) {
    assert.equal(failed[field],null);
  }
  for (const cacheRead of [1,1.25]) {
    const regular = measure(rows,{ ...report.rates,cacheRead });
    assert.deepEqual([regular.openingCeiling,regular.allCeiling],[0,0]);
  }
  const free = measure([{pass:true,cold:true,unknown:false,calls:[{...call(12),extraCost:0}]}],
    {input:0,output:0,cacheRead:0,cacheWrite:0});
  assert.deepEqual([free.spend,free.perSuccess,free.openingCeiling,free.allCeiling],[0,0,null,null]);
});
