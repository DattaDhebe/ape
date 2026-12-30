import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { protocol } from '../eval/agent/combined-checks/run.mjs';
import { published, report, verify } from '../eval/agent/combined-checks/report.mjs';
import { design as observedPlan } from '../eval/agent/observed-failure/holdout.mjs';
import * as observed from '../eval/agent/observed-failure/report.mjs';
import { afterSaveShare, files } from '../scripts/export-combined-checks.mjs';

const dir = 'docs/reporter/combined-checks';
const study = await protocol();
const followUp = await observedPlan();
const observedDir = 'docs/reporter/observed-failure';
const read = path => readFile(new URL('../'+path, import.meta.url),'utf8');
const script = await read(dir+'.js');
const html = await read(dir+'.html');

test('reproduce the published 373 calls and all public exports from anonymized evidence', async () => {
  const data = await published();
  const { attempts,rows } = data;
  assert.equal(attempts.length,72);
  assert.equal(attempts.reduce((n,t) => n+t.calls.length,0),373);
  assert.equal(attempts.filter(t => t.missing).length,0);
  assert.equal(attempts.filter(t => t.status === 'limit').length,2);
  assert.equal(attempts.filter(t => t.status === 'exit').length,1);
  const main = rows.filter(t => !t.repeat && t.left === 'baseline' && t.filter === 'all');
  assert.deepEqual(main.map(t => [t.agent,t.right,t.primary.a.first,t.primary.b.first,t.primary.lost,t.qualified]),[
    ['codex','save',7,9,1,false],['codex','both',7,7,3,false],
    ['claude','save',6,6,0,false],['claude','both',6,9,1,false],
  ]);
  const outputs = files(data);
  for (const [path,value] of Object.entries(outputs)) {
    assert.ok((await read(path)).replaceAll('\r\n','\n') === value, path);
  }
  const csv = outputs[dir+'.csv'];
  assert.equal(csv.trimEnd().split('\n').length,73);
  assert.doesNotMatch(csv,/function solve|[\\/]|NaN|Infinity/);
  const readme = await read('README.md');
  for (const t of main.filter(r => r.right === 'save')) {
    assert.ok(readme.includes((t.primary.savings*100).toFixed(2)+'%'));
  }
});

test('reproduce 307 calls, failure counts, paired changes and public outputs from the six untouched projects', async () => {
  const data = await observed.published('holdout');
  const {attempts,rows} = data;
  assert.equal(attempts.length,48);
  assert.equal(attempts.reduce((n,t) => n+t.calls.length,0),307);
  assert.equal(attempts.filter(t => t.missing).length,0);
  assert.equal(attempts.filter(t => t.status === 'limit').length,6);
  assert.equal(attempts.filter(t => t.status === 'exit').length,2);
  assert.ok(attempts.every(t => t.first === t.success && t.grouped === t.first));
  const main = rows.filter(r => !r.repeat && r.filter === 'all');
  const readme = await read('README.md');
  assert.deepEqual(main.map(r => {
    const {a,b,gained,lost} = r.primary;
    assert.ok(readme.includes((r.primary.savings*100).toFixed(2)+'%'));
    for (const v of [a,b]) {
      assert.ok(readme.includes(v.tokens.toLocaleString('en-US')));
      assert.ok(readme.includes('$'+v.perSuccess.toFixed(7)));
    }
    return [r.agent,a.first,b.first,a.working,b.working,gained,lost,a.calls,b.calls,r.qualified,r.inconclusive];
  }),[
    ['codex',2,2,3,2,1,1,79,76,false,true],
    ['claude',4,4,5,5,0,0,78,74,false,false],
  ]);
  assert.ok(rows.filter(r => r.filter === 'final').every(r => r.inconclusive &&
    r.primary.a.perSuccess === null && r.primary.b.perSuccess === null && r.primary.savings === null));
  const outputs = files(data);
  for (const [path,value] of Object.entries(outputs)) {
    assert.ok((await read(path)).replaceAll('\r\n','\n') === value,path);
  }
  const csv = outputs[observedDir+'.csv'];
  assert.equal(csv.trimEnd().split('\n').length,49);
  assert.doesNotMatch(csv,/function solve|[\\/]|NaN|Infinity/);
  assert.equal(csv.split('\n').filter(row => row.includes(',baseline,') && row.includes('Failed independent tests')).length,12);
});

test('only later calls after a confirmed failure and a successful save count towards the spending bound', () => {
  const call = {input:5,cacheRead:0,cacheWrite:0,output:1,extraCost:0};
  const write = {tool:'write_file',ok:true,at:2};
  const t = {arm:'baseline',before:true,tools:[{...write,at:1,ok:false},write],calls:[call,call,call]};
  const sample = [t,{...t,before:false},{...t,tools:[]}];
  const bound = afterSaveShare(sample,followUp.plan.rates);
  assert.equal(bound.calls,1);
  assert.equal(bound.tokens,6);
  assert.ok(Math.abs(bound.discount-1/9)<1e-12 && Math.abs(bound.full-1/9)<1e-12);
  assert.equal(afterSaveShare([{...t,missing:true}],followUp.plan.rates),null);
  assert.throws(() => afterSaveShare([{...t,arm:'observed'}],followUp.plan.rates));
});

// Exercise failure states independently of the measured trial. No test
// fixture is ever passed to the CLI that writes the static site.
function fixture(study,verify,report,scope) {
  const rows = study.blocks.flatMap(({ agent, arm, repeat, schedule }) => schedule.map(({id}) => ({
    agent, arm, repeat, id, working:false, problem:null, status:'complete', tools:[],
    calls:[{ input:agent === 'codex' ? 200 : 300, output:20, cacheRead:0, cacheWrite:0, extraCost:0 }],
  })));
  Object.assign(rows[0], { status:'unmetered', problem:'no-final' });
  const attempts = verify(study, { hash:study.planSha256, rows }, scope);
  return files({ study, attempts, ...report(study.plan, attempts) });
}

class Element {
  constructor() { this.children = []; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  setAttribute(name, value) { this[name] = String(value); }
  addEventListener(event, handler) { this[event] = handler; }
}

test('offline report, CSV and chart data keep undefined prices and all attempts', () => {
  const outputs = fixture(study,verify,report);
  const csv = outputs[dir+'.csv'].trim().split('\n');
  assert.equal(csv.length,73);
  const cols = csv[0].split(',');
  assert.ok(csv.every(row => row.split(',').length === cols.length));
  assert.equal(csv[1].split(',')[cols.indexOf('estimated')], '');
  assert.equal(csv[1].split(',')[cols.indexOf('knownEstimated')], '0.0002800');
  for (const text of Object.values(outputs)) assert.doesNotMatch(text,/NaN|Infinity|function solve|undefined%/);
});

function checkFilters(html, data, viewCount, trialCount, setups, stats) {
  const elements = Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(m => [m[1],new Element()]));
  const document = { getElementById: name => elements[name], createElement: () => new Element() };
  const context = { document, window:{} };
  runInNewContext(data,context);
  const { views, trials } = context.window.apeChecks;
  assert.equal(views.length,viewCount);
  assert.equal(trials.length,trialCount);
  const select = (agent,filter,repeat,rate) => {
    for (const [key,value] of Object.entries({ agent,filter,round:String(repeat),rate })) elements[key].value = value;
  };
  select('codex','all',0,'discount');
  runInNewContext(script,context);
  assert.match(elements.limit.textContent,/missing charge/);
  for (const {agent,filter,repeat,arms,pairs} of views) {
    assert.equal(pairs.length,setups === 3 ? 3 : 1);
    for (const price of ['discount','full']) {
      select(agent,filter,repeat,price);
      elements.filter.change();
      assert.equal(elements.projects.children.length,arms.baseline.attempts);
      assert.equal(elements.charts.children.length,setups);
      assert.ok(elements.charts.children.every(r => r.children[1]['aria-valuetext'] === 'Undefined'));
      assert.equal(elements.usage.children.length,stats);
    }
  }
}

test('filters match all projects, price scenarios and agents even with no successes', () => {
  const outputs = fixture(study,verify,report);
  checkFilters(html,outputs[dir+'-data.js'],48,72,3,12);
});

test('failure-triggered checks keep all 48 attempts visible even when metering fails', async () => {
  const outputs = fixture(followUp,observed.verify,observed.report,'holdout');
  const csv = outputs[observedDir+'.csv'].trim().split('\n');
  assert.equal(csv.length,49);
  const cols = csv[0].split(',');
  assert.ok(csv.every(row => row.split(',').length === cols.length));
  assert.ok(cols.includes('sawAutomaticPass') && cols.includes('groupedVerified'));
  assert.equal(csv[1].split(',')[cols.indexOf('estimated')], '');
  assert.equal(csv[1].split(',')[cols.indexOf('enabled')], '');
  for (const text of Object.values(outputs)) assert.doesNotMatch(text,/NaN|Infinity|function solve|undefined%/);
  const markdown = outputs['eval/agent/observed-failure/results.md'];
  assert.match(markdown,/Missing usage also leaves tool and receipt counts incomplete/);
  assert.doesNotMatch(markdown,/Without 01|Without 04|six projects|three setups/);
  checkFilters(await read(observedDir+'.html'),outputs[observedDir+'-data.js'],36,48,2,17);
});
