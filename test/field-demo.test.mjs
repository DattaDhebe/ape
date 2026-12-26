import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { setupDemo, setupStudy } from '../docs/fields/page.mjs';
import { copyFields } from '../docs/fields/lookup.mjs';

const read = file => readFileSync(new URL('../docs/fields/' + file, import.meta.url), 'utf8');
const html = read('index.html');
const contents = node => [node.textContent, ...node.children.map(contents)]
  .filter(value => value !== undefined).join(' ').trim();

function render(results = [], integrated, query = '') {
  const element = () => ({
    children: [], dataset: {},
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
    addEventListener(type, callback) { this[type] = callback; },
  });
  const ui = {};
  for (const [, id] of html.matchAll(/ id="([^"]+)"/g)) {
    assert.ok(!Object.hasOwn(ui, id), 'Duplicate ID ' + id);
    ui[id] = element();
  }
  for (const id of ['example', 'study-choice', 'group', 'repeat', 'pricing']) {
    ui[id].value = html.split('id="' + id + '"')[1].match(/<option value="([^"]+)"/)[1];
  }
  ui.page = {
    location: new URL('https://example.org/fields/' + query),
    history: { replaceState(state, title, url) { ui.page.location = new URL(url); } },
  };
  const document = { getElementById: id => ui[id], createElement: element, defaultView: ui.page };
  setupDemo(document);
  setupStudy(document, results, integrated);
  return ui;
}

test('local field preview runs the shared copier on editable fictional data and clears stale answers', () => {
  assert.match(html, /connect-src 'none'/);
  assert.match(html, /npx --ignore-scripts DattaDhebe\/ape fields --file package.json --yes/);
  assert.doesNotMatch(read('page.mjs'), /innerHTML|fetch\(|localStorage|sessionStorage|XMLHttpRequest|sendBeacon/);
  const ui = render();
  assert.equal(ui.demo.hidden, false);
  assert.equal(ui.fallback.hidden, true);
  assert.equal(ui.filename.textContent, 'package.json');
  assert.equal(ui.output.textContent, copyFields(ui.request.value, ui.source.value));
  assert.deepEqual(JSON.parse(ui.output.textContent), { name: 'trail-atlas', version: '1.3.0', license: 'MIT' });
  ui.source.value = '{"name":"<b>text</b>","version":"002","license":null}';
  ui.source.input();
  assert.equal(ui.output.textContent, ui.source.value);
  assert.equal(ui.output.children.length, 0);
  for (const source of ['{}', 'bad', '{"name":"a","name":"b","version":"002","license":null}']) {
    ui.source.value = source;
    ui.source.input();
    assert.equal(ui.output.textContent, ui.request.value);
    assert.equal(ui.decision.dataset.local, 'false');
  }
  ui.reset.click();
  ui.request.value = 'From other.json, return name as JSON.';
  ui.request.input();
  assert.equal(ui.output.textContent, ui.request.value);
  assert.match(ui.reason.textContent, /Only package.json/);
  ui.request.value = '';
  ui.request.input();
  assert.equal(ui.output.textContent, '');
  assert.match(ui.decision.textContent, /Waiting/);
});

test('unique rows preserve primitive types and ambiguous or calculated results keep the exact request', () => {
  const ui = render();
  ui.example.value = 'route';
  ui.example.change();
  assert.equal(ui.filename.textContent, 'routes.json');
  assert.equal(ui.output.textContent, '{"name":"Quarry","km":7,"closed":false}');
  ui.example.value = 'ambiguous';
  ui.example.change();
  assert.match(ui.reason.textContent, /Exactly one row/);
  assert.equal(ui.output.textContent, ui.request.value);
  ui.source.value = JSON.stringify(JSON.parse(ui.source.value).slice(1));
  ui.source.input();
  assert.equal(ui.output.textContent, '{"name":"Quarry","km":7}');
  ui.example.value = 'total';
  ui.example.change();
  assert.equal(ui.decision.textContent, 'Needs an agent');
  assert.equal(ui.output.textContent, ui.request.value);
  ui.request.value = '   ' + ui.request.value + '  \n';
  ui.request.input();
  assert.equal(ui.output.textContent, ui.request.value);
});

const arm = { attempts: 8, passes: 3, calls: 11, unknown: 0, local: 0, cost: 0.12, full: 0.24, working: 3,
  input: 1000, output: 203, cacheRead: 120, cacheWrite: 3 };
const row = { agent: 'codex', group: 'all', repeat: 0, lost: 1, gained: 2, baseline: arm,
  optimized: { ...arm, passes: 4, calls: 9, cost: 0.08, full: 0.4, local: 2 } };

test('client comparisons use the chosen workload, prices and repeat, independent of preview edits', () => {
  const ui = render([row, { ...row, agent: 'claude', lost: 0, gained: 0, optimized: arm },
    { ...row, group: 'extraction', repeat: 2, optimized: { ...row.optimized, cost: 0, local: 8, calls: 0 } },
    { ...row, group: 'code', repeat: 2, optimized: { ...row.optimized, local: 0, working: 5 } }]);
  assert.equal(ui['study-view'].hidden, false);
  assert.equal(ui['study-fallback'].hidden, true);
  const [codex, claude] = ui.comparison.children.map(contents);
  assert.match(codex, /Codex .*First passes 3 of 8 4 of 8 Local answers 0 2 Metered calls 11 9/);
  assert.match(codex, /Metered tokens 1,326 1,326 Cache reads 120 120 Output tokens 203 203/);
  assert.match(codex, /Cost per success \$0\.040000 \$0\.020000 50\.00% lower .*1 lost · 2 gained/);
  assert.match(claude, /Claude Code .*No change in cost per success/);
  ui.source.value = '{}';
  ui.source.input();
  assert.deepEqual(ui.comparison.children.map(contents), [codex, claude]);
  ui.pricing.value = 'full';
  ui.pricing.change();
  assert.match(contents(ui.comparison), /Cost per success \$0\.080000 \$0\.100000 25\.00% higher/);
  ui.pricing.value = 'cost';
  ui.pricing.change();
  ui.group.value = 'extraction';
  ui.group.change();
  assert.match(contents(ui.comparison), /Missing results for Codex/);
  ui.repeat.value = '2';
  ui.repeat.change();
  assert.match(contents(ui.comparison), /100\.00% lower/);
  ui.group.value = 'code';
  ui.group.change();
  assert.match(ui.scope.textContent, /controls/);
  assert.match(contents(ui.comparison), /Working fixes 3 5 .*Variation · 50\.00% lower/);
});

test('a missing charge or zero passes in either arm leaves savings undefined', () => {
  for (const key of ['baseline', 'optimized']) {
    for (const change of [{ passes: 0 }, { unknown: 1 }, { cost: null }]) {
      const ui = render([{ ...row, [key]: { ...row[key], ...change } }]);
      const totals = contents(ui.comparison);
      assert.match(totals, change.passes === 0 ? /No passes .*Savings undefined/ : /Savings unknown/);
      assert.doesNotMatch(totals, /NaN|Infinity|% lower|% higher/);
    }
  }
});

const combined = {
  ...row, lostFixes: 1,
  baseline: { ...arm, manual: 5, automatic: 0 },
  optimized: { ...row.optimized, manual: 2, automatic: 3, local: 0, working: 5 },
};

test('selecting the combined study changes the report, summary and share link without resetting edits', () => {
  assert.match(html, /id="integrated-report" href="[^"]+\/eval\/agent\/integrated\/README\.md"/);
  const ui = render([row], [combined]);
  const choice = ui['study-choice'];
  assert.equal(choice.value, 'lookup');
  assert.equal(ui['integrated-summary'].hidden, true);
  ui.request.value = 'Keep my own request';
  ui.request.input();
  choice.value = 'integrated';
  choice.change();
  assert.equal(ui.page.location.search + ui.page.location.hash, '?study=integrated#study');
  assert.equal(ui['lookup-summary'].hidden, true);
  assert.equal(ui['lookup-report'].hidden, true);
  assert.equal(ui['integrated-summary'].hidden, false);
  assert.equal(ui['integrated-report'].hidden, false);
  assert.equal(ui['integrated-checks'].hidden, false);
  assert.match(contents(ui.comparison), /Manual tests 5 2 Host tests 0 3/);
  choice.value = 'lookup';
  choice.change();
  assert.equal(ui.page.location.search, '');
  assert.equal(ui['lookup-summary'].hidden, false);
  assert.equal(ui['lookup-report'].hidden, false);
  assert.equal(ui['integrated-summary'].hidden, true);
  assert.equal(ui['integrated-report'].hidden, true);
  assert.equal(ui['integrated-checks'].hidden, true);
  assert.doesNotMatch(contents(ui.comparison), /Host tests|Estimated ·/);
  assert.equal(ui.output.textContent, 'Keep my own request');
});

test('the combined study compares both clients at each workload, round and price', () => {
  const samples = [];
  for (const group of ['all', 'extraction', 'code', 'classification', 'writing']) {
    for (const repeat of [0, 1, 2]) {
      for (const agent of ['codex', 'claude']) {
        samples.push({ ...combined, group, repeat, agent, optimized: { ...combined.optimized, calls: samples.length + 1 } });
      }
    }
  }
  const ui = render([row], samples, '?study=integrated#study');
  assert.equal(ui['study-choice'].value, 'integrated');
  for (const { group, repeat, agent, optimized } of samples) {
    ui.group.value = group;
    ui.group.change();
    ui.repeat.value = String(repeat);
    ui.repeat.change();
    assert.doesNotMatch(ui.scope.textContent, /variation|controls/i);
    for (const pricing of ['cost', 'full']) {
      ui.pricing.value = pricing;
      ui.pricing.change();
      const card = ui.comparison.children[agent === 'codex' ? 0 : 1];
      const data = contents(card);
      assert.match(data, agent === 'codex' ? /^Codex / : /^Claude Code /);
      assert.ok(data.includes('Metered calls 11 ' + optimized.calls + ' '));
      assert.match(data, pricing === 'cost' ? /Estimated · 50\.00% lower/ : /Estimated · 25\.00% higher/);
      assert.match(data, /First passes · 1 lost · 2 gained/);
      assert.doesNotMatch(data, /Variation/);
      if (group === 'code') {
        assert.match(data, /Working fixes 3 5 Manual tests 5 2 Host tests 0 3/);
        assert.match(data, /Working fixes · 1 lost/);
        assert.equal(card.children.at(-1).className, 'warning');
      } else assert.doesNotMatch(data, /Working fixes/);
    }
  }
});

test('an unavailable combined study never shows stale lookup figures and the demo remains usable', () => {
  const ui = render([row], undefined, '?study=integrated#study');
  assert.match(ui.scope.textContent, /unavailable/);
  assert.equal(ui.comparison.children.length, 0);
  assert.equal(ui['lookup-summary'].hidden, true);
  ui['study-choice'].value = 'lookup';
  ui['study-choice'].change();
  assert.match(contents(ui.comparison), /Local answers 0 2/);
  ui['study-choice'].value = 'integrated';
  ui['study-choice'].change();
  assert.equal(ui.comparison.children.length, 0);
  ui.example.value = 'route';
  ui.example.change();
  assert.match(ui.output.textContent, /Quarry/);
});

test('the combined study withholds price changes for missing usage or zero passes', () => {
  const ui = render([row], [
    { ...combined, optimized: { ...combined.optimized, unknown: 1 } },
    { ...combined, agent: 'claude', baseline: { ...combined.baseline, passes: 0 } },
  ], '?study=integrated#study');
  const [codex, claude] = ui.comparison.children.map(contents);
  assert.match(codex, /Missing usage 0 1 .*Savings unknown/);
  assert.match(claude, /No passes .*Savings undefined/);
  assert.doesNotMatch(contents(ui.comparison), /% lower|% higher|NaN|Infinity/);
});
