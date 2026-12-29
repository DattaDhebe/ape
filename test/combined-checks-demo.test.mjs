import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { protocol } from '../eval/agent/combined-checks/run.mjs';
import { published, report, verify } from '../eval/agent/combined-checks/report.mjs';
import { files } from '../scripts/export-combined-checks.mjs';

const dir = 'docs/reporter/combined-checks';
const study = await protocol();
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

// Exercise failure states independently of the measured trial. No test
// fixture is ever passed to the CLI that writes the static site.
function fixture() {
  const rows = study.blocks.flatMap(({ agent, arm, repeat, schedule }) => schedule.map(({id}) => ({
    agent, arm, repeat, id, working:false, problem:null, status:'complete', tools:[],
    calls:[{ input:agent === 'codex' ? 200 : 300, output:20, cacheRead:0, cacheWrite:0, extraCost:0 }],
  })));
  Object.assign(rows[0], { status:'unmetered', problem:'no-final' });
  const attempts = verify(study, { hash:study.planSha256, rows });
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
  const outputs = fixture();
  const csv = outputs[dir+'.csv'].trim().split('\n');
  assert.equal(csv.length,73);
  const cols = csv[0].split(',');
  assert.ok(csv.every(row => row.split(',').length === cols.length));
  assert.equal(csv[1].split(',')[cols.indexOf('estimated')], '');
  assert.equal(csv[1].split(',')[cols.indexOf('knownEstimated')], '0.0002800');
  for (const text of Object.values(outputs)) assert.doesNotMatch(text,/NaN|Infinity|function solve|undefined%/);
});

test('filters match all projects, price scenarios and agents even with no successes', () => {
  const elements = Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(m => [m[1],new Element()]));
  const document = { getElementById: name => elements[name], createElement: () => new Element() };
  const context = { document, window:{} };
  runInNewContext(fixture()[dir+'-data.js'],context);
  const { views, trials } = context.window.apeChecks;
  assert.equal(views.length,48);
  assert.equal(trials.length,72);
  const select = (agent,filter,repeat,rate) => {
    for (const [key,value] of Object.entries({ agent,filter,round:String(repeat),rate })) elements[key].value = value;
  };
  select('codex','all',0,'discount');
  runInNewContext(script,context);
  assert.match(elements.limit.textContent,/missing charge/);
  for (const {agent,filter,repeat,arms,pairs} of views) {
    assert.equal(pairs.length,3);
    for (const price of ['discount','full']) {
      select(agent,filter,repeat,price);
      elements.filter.change();
      assert.equal(elements.projects.children.length,arms.baseline.attempts);
      assert.equal(elements.charts.children.length,3);
      assert.ok(elements.charts.children.every(r => r.children[1]['aria-valuetext'] === 'Undefined'));
      assert.equal(elements.usage.children.length,12);
    }
  }
});
