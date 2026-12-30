import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import { build } from '../scripts/export-live-benchmarks.mjs';
import { build as modelExport } from '../scripts/export-models.mjs';

const read = async path => (await readFile(new URL('../'+path,import.meta.url),'utf8')).replaceAll('\r\n','\n');
const [html,script,agents,readme,report,models] = await Promise.all([
  ...['docs/benchmarks/index.html','docs/benchmarks/play.js','docs/benchmarks/agents.js',
    'README.md','eval/global/MODELS.md'].map(read),modelExport(),
]);

test('the live charts use the seven agent comparisons and five direct models', async () => {
  assert.equal(agents,await build());
  const data = runInNewContext(agents+'\nagentStudies');
  assert.equal(Object.keys(data).length,7);
  assert.equal(data.state.length,5);
  assert.ok(data.state.every(p => p.before.n === 16 && p.after.n === 16 && typeof p.matched === 'boolean'));
  assert.match(html,/connect-src 'none'/);
  assert.doesNotMatch(html+script,/<img |<canvas|\.png|\.gif|\.svg|fetch\(|innerHTML/);
  assert.doesNotMatch(readme,/assets\/(?:cache-comparison|benchmark-|agent-savings|accuracy-|verified-repairs|savings-dashboard|save-test-)/);
  for (const key of [...Object.keys(data),'models']) {
    assert.ok(html.includes('value="'+key+'"'));
    assert.ok(readme.includes('/benchmarks/?play=1#'+key));
  }
  for (const pairs of Object.values(data)) for (const {before:a,after:b,lost,gained} of pairs) {
    assert.equal(a.n,b.n);
    assert.equal(b.passed,a.passed+gained-lost);
    for (const arm of [a,b]) {
      assert.ok(Object.values(arm).every(Number.isFinite));
      assert.ok(arm.n>=arm.passed && arm.success>=arm.passed);
    }
  }
  for (const {name,rows} of models.study.models) {
    const r = rows.find(t=>!t.round && t.language==='all' && t.task==='all');
    const pair = metric => [r.baseline,r.candidate].map(metric).join(' → ');
    const cells = [name, pair(v=>v.passes), r.lost+' / '+r.gained, pair(v=>v.tokens.toLocaleString('en-US')),
      pair(v=>v.perSuccess===null?'—':'$'+v.perSuccess.toFixed(7)), r.saved===null?'Undefined':
        (100*Math.abs(r.saved)).toFixed(2)+'% '+(r.saved>0?'lower':'higher')];
    for (const page of [readme,report]) assert.ok(page.includes(cells.join(' | ')),name);
  }
});

function browser(reduce=false) {
  let timer;
  function node() {
    return {
      children:[],style:{},dataset:{},classList:{add(){},remove(){},toggle(){}},
      addEventListener(event,fn){this[event]=fn;},
      setAttribute(k,v){this[k]=v;},
      querySelectorAll(){return [];},
      append(...items){this.children.push(...items);},
      replaceChildren(){this.children=[];},
    };
  }
  const ui = Object.fromEntries(Array.from(html.matchAll(/\bid="(.*?)"/g), m => [m[1],node()]));
  const metrics = ['passes','tokens','cost'].map(measure=>Object.assign(node(),{dataset:{measure}}));
  const win = {
    document:Object.assign(node(),{getElementById:id=>ui[id],querySelectorAll:()=>metrics,createElement:node}),
    addEventListener(){}, matchMedia:()=>Object.assign(node(),{matches:reduce}),
    URLSearchParams, location:{hash:'#repeat',search:'?play=1',protocol:'file:'},
    performance:{now:()=>0},setTimeout(fn){timer=fn;return 1;},clearTimeout(){timer=null;},
  };
  runInNewContext([agents,models.script,script].join('\n'),win);
  return {ui,metrics,tick:()=>timer(),active:()=>!!timer,
    labels:()=>ui.chart.children.map(row=>row.children[2].textContent),
    select:key=>{ui.experiment.value=key;ui.experiment.change();}};
}

test('play, pause and resume reach both prices, keep failed rows and stop at the final metric',()=>{
  const b = browser();
  assert.ok(b.active());
  assert.deepEqual(b.labels(),['+1 pass','No change']);
  b.tick();
  assert.deepEqual(b.labels(),['+1.68%','+3.61%']);
  b.ui.play.click();
  assert.ok(!b.active());
  b.ui.play.click();
  b.tick();
  assert.ok(!b.active());
  assert.deepEqual(b.labels(),['−37.29%','−42.00%']);
  b.ui.full.click();
  assert.deepEqual(b.labels(),['−6.48%','+4.35%']);
  b.ui.low.click();
  b.select('repairs');
  assert.deepEqual(b.labels(),['—','−10.41%']);
  b.select('models');
  assert.deepEqual(b.labels(),['−32.13%','+32.08%','—','−50.95%','+24.19%']);
  assert.equal(b.ui.price.hidden,true);
  b.select('short');
  assert.deepEqual(b.labels(),['+1.35%','+1.11%','+2.93%']);
  b.select('reporter');
  assert.deepEqual(b.labels(),['+51.30%','+50.57%']);
});

test('reduced motion opens the same results without autoplay and manual controls work',()=>{
  const b=browser(true);
  assert.ok(!b.active());
  b.metrics[2].click();
  assert.deepEqual(b.labels(),['−37.29%','−42.00%']);
  b.select('first');
  assert.deepEqual(b.labels(),['−51.12%','−61.87%']);
  b.select('format');
  b.metrics[0].click();
  assert.deepEqual(b.labels(),['+11 passes','+2 passes']);
});
