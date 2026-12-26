import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { setupDemo, setupStudy } from '../docs/fields/page.mjs';
import { copyFields } from '../docs/fields/lookup.mjs';

const read = file => readFileSync(new URL('../docs/fields/' + file, import.meta.url), 'utf8');
const html = read('index.html');
const contents = node => [node.textContent, ...node.children.map(contents)]
  .filter(value => value !== undefined).join(' ').trim();

function render(results = []) {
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
  for (const id of ['example', 'group', 'repeat', 'pricing']) {
    ui[id].value = html.split('id="' + id + '"')[1].match(/<option value="([^"]+)"/)[1];
  }
  const document = { getElementById: id => ui[id], createElement: element };
  setupDemo(document);
  setupStudy(document, results);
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
