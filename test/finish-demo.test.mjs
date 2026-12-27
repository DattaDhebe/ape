import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import finish from '../docs/reporter/finish.js';
import { finishRepair } from '../profiles/finish-repair.mjs';
import { savings } from '../eval/agent/finish/report.mjs';

const read = type => readFileSync(new URL('../docs/reporter/finish.' + type, import.meta.url), 'utf8');
const original = '0'.repeat(64), revision = '1'.repeat(64);
const receipt = (origin, passed) => ({ origin, counts: {
  total: 2, passed, failed: 2 - passed, skipped: 0, cancelled: 0, todo: 0,
} });

test('the offline example matches the host callback in all 32 states', () => {
  assert.match(read('html'), /connect-src 'none'/);
  assert.doesNotMatch(read('js'), /fetch\(|innerHTML|localStorage|sessionStorage|eval\(/);
  let local = 0;
  for (let bits = 0; bits < 32; bits++) {
    const [counts, done, before, after, current] = [1, 2, 4, 8, 16].map(i => Boolean(bits & i));
    const demo = finish.finishExample({ counts, done, before, after, current });
    const result = finishRepair({
      approved: true, countsOnly: counts, drained: done, singleCheck: true, original,
      current: current ? revision : '2'.repeat(64),
      state: { version: 1, before: true, automatic: true, revision,
        first: receipt('host', before ? 1 : 2), last: receipt('manual', after ? 2 : 1) },
    });
    assert.equal(demo.text ?? null, result);
    assert.ok(demo.reason);
    local += Number(!!result);
  }
  assert.equal(local, 1);
});

const a = { cost: 1, full: 2, input: 10, output: 2, cacheRead: 3, cacheWrite: 4, manual: 1, automatic: 0,
  finishes: 0, attempts: 4, passes: 0, working: 2, unknown: 0, calls: 8, observed: 0 };
const b = { ...a, cost: 1.1, full: 2.2, passes: 2, automatic: 3 };
const c = { ...b, cost: 0.9, full: 1.9, finishes: 1, calls: 7, passes: 3, working: 3 };

test('the page and frozen scorer price each project run once, with no price for a missing charge or zero passes', () => {
  for (const rate of ['cost', 'full']) for (const fee of [0, 0.001, 1]) {
    const price = t => finish.finishPrice(t, rate, fee);
    assert.equal(price(a).each, null);
    assert.equal(price(a).spend, a[rate] + fee);
    assert.equal(price(c).spend, c[rate] + fee * 4);
    assert.equal(1 - price(c).each / price(b).each, savings({ baseline: b, optimized: c }, rate, fee));
    for (const change of [{ unknown: 1 }, { [rate]: null }, { manual: -1 }, { automatic: undefined }]) {
      assert.deepEqual(price({ ...b, ...change }), { spend: null, each: null });
    }
  }
  for (const fee of [-1, null, NaN, Infinity]) assert.equal(finish.finishPrice(c, 'cost', fee).each, null);
});

function preview(rows) {
  function element() {
    return {
      children: [], append(...nodes) { this.children.push(...nodes); },
      replaceChildren(...nodes) { this.children = nodes; },
      addEventListener(type, fn) { this[type] = fn; },
      cloneNode() { return this; },
    };
  }
  const html = read('html');
  const ui = Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(m => [m[1], element()]));
  for (const name of ['group', 'pricing', 'repeat']) {
    ui[name].value = html.split('id="' + name + '"')[1].match(/<option value="([^"]+)"/)[1];
  }
  for (const choice of html.matchAll(/id="([^"]+)" type="checkbox" checked/g)) ui[choice[1]].checked = true;
  ui.fee.value = '0';
  finish.finishPage({ getElementById: id => ui[id], createElement: element }, rows);
  return ui;
}
const contents = el => [el.textContent, ...el.children.map(contents)].join(' ').replace(/\s+/g, ' ');

test('the example still works if the study data is missing', () => {
  const ui = preview();
  assert.match(ui.observed.textContent, /after save\) PASS/);
  ui.counts.checked = false;
  ui.counts.change();
  assert.match(ui.reason.textContent, /explanation/);
  assert.equal(ui.observed.hidden, true);
  ui.reset.click();
  assert.equal(ui.observed.hidden, false);
  assert.match(ui.verdict.textContent, /Skip/);
});

test('the three comparisons use the correct denominators and show losses, fees and missing data', () => {
  const data = [['baseline', 'optimized', a, c], ['baseline', 'receipts', a, b], ['receipts', 'optimized', b, c]]
    .map(([from, to, baseline, optimized]) => ({ from, to, baseline, optimized, agent: 'codex',
      group: 'all', repeat: 0, lost: 0, gained: optimized.passes - baseline.passes, lostFixes: 1 }));
  const rows = data.concat(Array(87).fill({ agent: 'none' }));
  const ui = preview(rows);
  assert.match(contents(ui.tables), /First passes 0\/4 2\/4 3\/4/);
  assert.match(contents(ui.tables), /Tokens 19 19 19/);
  assert.match(contents(ui.tables), /Per success No passes \$0\.55000 \$0\.30000/);
  assert.match(contents(ui.tables), /Receipts → Local 45\.5% less/);
  assert.match(contents(ui.tables), /working fixes lost 1/);
  assert.match(contents(ui.tables), /Missing results for Claude Code/);
  assert.match(ui.scope.textContent, /directly 1 time/);
  ui.pricing.value = 'full';
  ui.pricing.change();
  ui.fee.value = '0.1';
  ui.fee.input();
  assert.match(contents(ui.tables), /Est\. spend \$2\.10000 \$2\.60000 \$2\.30000/);
  for (const value of ['', '-1', 'NaN', '1000001']) {
    ui.fee.value = value;
    ui.fee.input();
    assert.equal(ui.tables.children.length, 0);
    assert.match(ui.scope.textContent, /Enter a test price/);
  }
});
