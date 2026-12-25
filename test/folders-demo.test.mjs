import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { sha256 } from '../eval/run.mjs';
import { summarize } from '../eval/agent/folders/report.mjs';
import { studyData } from '../scripts/export-folders.mjs';

const file = name => new URL('../' + name, import.meta.url);
const read = name => readFileSync(file(name), 'utf8').replaceAll('\r\n', '\n');
const raw = read('eval/agent/folders/plan.json');
const plan = JSON.parse(raw);
const requests = JSON.parse(read('eval/agent/scoped/requests.json'));
const html = read('docs/scope/study.html');
const code = read('docs/scope/study.js');

// No synthetic observations leave the test process.
function sample() {
  const rows = [];
  for (const agent of ['codex', 'claude']) for (const repeat of [1, 2]) {
    for (const arm of ['baseline', 'optimized']) for (const { id } of requests) {
      const missing = agent === 'claude' && repeat === 2 && id === 'code-01' && arm === 'optimized';
      const fail = id === 'code-02' && arm === 'optimized' || id.startsWith('writing-') && repeat === 2;
      rows.push({ agent, arm, id, repeat, answer: 'private answer', tools: [{ log: 'private log' }],
        pass: !fail && !missing, status: missing ? 'unmetered' : 'complete',
        calls: [{ input: arm === 'baseline' ? 996 : 50, cacheRead: arm === 'baseline' ? 0 : 1000,
          cacheWrite: 0, output: 1 }] });
    }
  }
  return summarize(rows, plan);
}

function browser(script) {
  const element = tag => ({
    tag, children: [],
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
    addEventListener(name, fn) { this[name] = fn; },
  });
  const ui = Object.fromEntries(Array.from(html.matchAll(/ id="([^"]+)"/g), m => [m[1], element()]));
  for (const [, id, options] of html.matchAll(/<select id="([^"]+)">([^]*?)<\/select>/g)) {
    ui[id].value = options.match(/value="([^"]+)"/)[1];
  }
  ui.study.hidden = true;
  ui.fallback.hidden = false;
  const document = { getElementById: id => ui[id], createElement: element };
  runInNewContext(script + '\n' + code, { document });
  return ui;
}
const text = node => [node.textContent, ...node.children.map(text)].filter(Boolean).join(' ');
const choose = (select, value) => { select.value = value; select.change(); };

test('the offline demo explains setup and estimates using the same pricing and plan as the recorded study', () => {
  assert.match(html, /connect-src 'none'/);
  assert.deepEqual(Array.from(html.matchAll(/<script src="(.*?)" defer>/g), m => m[1]),
    ['study-data.js', 'study.js']);
  assert.deepEqual(plan.rates, { input: 1, output: 4, cacheRead: 0.1, cacheWrite: 1.25 });
  assert.equal(plan.repeats, 2);
  assert.equal(plan.limit, 8);
  assert.equal(plan.uses, 200);
  assert.ok(html.includes(plan.runtime.model));
  for (const phrase of ['index.html#results', 'index.html#setup', 'folders/evidence.json', '200 uses',
    'reads cost $0.10', 'writes cost $1.25', 'Ollama issued no bill', 'uploads nothing']) {
    assert.ok(html.includes(phrase), phrase);
  }
  const missing = browser('');
  assert.equal(missing.study.hidden, true);
  assert.equal(missing.fallback.hidden, false);
});

test('the exported script permits only the public aggregates and requires the complete comparison', () => {
  const rows = sample();
  const original = studyData(rows);
  rows[0].answer = 'private answer';
  rows[0].optimized.log = 'private log';
  rows[0].reasons.push('private prompt');
  assert.equal(studyData(rows), original);
  assert.ok(!original.includes('private'));
  assert.throws(() => studyData(rows.slice(1)));
  assert.throws(() => studyData([rows[1], ...rows.slice(1)]));
  rows[0].baseline.calls = 'private token ledger';
  assert.throws(() => studyData(rows));
});

test('both clients, repeats and price choices match the scored costs, decisions, missing calls and pass counts', () => {
  const report = sample();
  const ui = browser(studyData(report));
  assert.equal(ui.study.hidden, false);
  assert.equal(ui.fallback.hidden, true);
  assert.equal(ui.client.value, 'codex');
  assert.equal(ui.repeat.value, 'all');
  assert.equal(ui.pricing.value, 'discounted');
  assert.match(ui.pairs.textContent, /2 lost/);
  const money = value => value === null ? 'Undefined' : '$' + value.toFixed(6);
  for (const agent of ['codex', 'claude']) for (const repeat of [1, 2, 'all']) {
    choose(ui.client, agent);
    choose(ui.repeat, String(repeat));
    const selected = report.filter(r => r.agent === agent && r.repeat === repeat);
    const all = selected.find(r => r.workload === 'all');
    for (const mode of ['discounted', 'full']) {
      choose(ui.pricing, mode);
      const cost = mode === 'discounted' ? 'costPerSuccess' : 'fullCostPerSuccess';
      assert.equal(ui['original-cost'].textContent, money(all.baseline[cost]));
      assert.equal(ui['scoped-cost'].textContent, money(all.optimized[cost]));
      assert.equal(ui['original-bar'].max, all.baseline.attempts);
      assert.equal(ui['scoped-bar'].value, all.optimized.passes);
      assert.ok(text(ui.totals).includes('Unmetered calls 0 ' + all.optimized.missing));
      if (all.cacheMismatch) {
        assert.match(ui.caution.textContent, /Calls missing usage.*cache history/);
        assert.equal(ui.change.textContent, 'Undefined');
        assert.equal(ui.decision.textContent, 'Inconclusive');
      } else {
        assert.match(ui.change.textContent, mode === 'discounted' ? /less/ : /more/);
      }
      const cards = ui.workloads.children;
      assert.equal(cards.length, 4);
      for (const [i, name] of ['code', 'extraction', 'classification', 'writing'].entries()) {
        const r = selected.find(row => row.workload === name);
        const content = text(cards[i]);
        const totals = [r.baseline, r.optimized];
        assert.ok(content.includes('First passes ' + totals.map(a => a.passes + ' of ' + a.attempts).join(' ')));
        assert.ok(content.includes('Cost per success ' + totals.map(a => money(a[cost])).join(' ')));
        assert.ok(content.includes(r.gained + ' gained · ' + r.lost + ' lost'));
        if (r.inconclusive) assert.ok(content.includes('Inconclusive'));
        if (name === 'writing' && repeat === 2) assert.match(content, /Undefined.*no successful tasks/);
      }
    }
  }
});

test('publish demo data together with the evidence and match the frozen plan', async () => {
  const evidence = 'eval/agent/folders/evidence.json';
  const data = 'docs/scope/study-data.js';
  assert.equal(existsSync(file(evidence)), existsSync(file(data)));
  if (!existsSync(file(evidence))) {
    assert.ok(!read('docs/scope/index.html').includes('study.html'), 'Linked study needs evidence and data.');
    return;
  }
  const { planSha256, rows } = JSON.parse(read(evidence));
  assert.equal(sha256(raw), planSha256);
  assert.equal(read(data), studyData(summarize(rows, plan)));
  const { published } = await import('../eval/agent/folders/evidence.mjs');
  assert.equal(read(data), studyData(await published()));
});
