import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import edges from '../docs/reporter/edges.js';
import { compareEdges } from '../profiles/comparison.mjs';
import { gradeCode } from '../eval/agent/code-grade.mjs';
import { savings } from '../eval/agent/edges/report.mjs';

const source = 'function solve(order) { return order.total > 50; }';
const read = type => readFileSync(new URL('../docs/reporter/edges.' + type, import.meta.url), 'utf8');

test('the four browser examples agree with the actual trial and independent outcomes', async () => {
  assert.match(read('html'), /connect-src 'none'/);
  assert.doesNotMatch(read('js'), /fetch\(|innerHTML|localStorage|sessionStorage|eval\(/);
  for (const exclude of [true, false]) for (const extra of [true, false]) {
    const demo = edges.deliveryExample(exclude, extra);
    const tests = [[50, false], [49, false], [60, true]].map(([total, express], i) => ({
      input: { total, express }, expected: i === 0 || i === 2 && !exclude, preserveInput: true,
    }));
    const subset = extra ? tests : tests.slice(0, 2);
    const stats = [];
    const trial = await compareEdges({ approved: true, source, async check(code) {
      const results = await Promise.all(subset.map(t => gradeCode(code, [t])));
      stats.push(results.filter(Boolean).length);
      return results;
    } });
    assert.equal(!!trial.hint, demo.suggest);
    assert.equal(demo.correct, await gradeCode(source.replace('>', '>='), tests));
    assert.equal(demo.tests, subset.length);
    assert.deepEqual([demo.original, demo.changed], stats);
    assert.equal(demo.cases[2].visible, extra);
    assert.equal(demo.cases[2].expected, !exclude);
  }
});

test('local trial costs do not double count project runs, partial usage or zero passes', () => {
  const a = { cost: 1, full: 4, manual: 1, automatic: 2, probes: 3, passes: 2, unknown: 0 };
  assert.deepEqual(edges.estimateEdge(a, 'cost', 1, 2), { spend: 10, each: 5 });
  assert.deepEqual(edges.estimateEdge({ ...a, passes: 0 }, 'full', 1, 2), { spend: 13, each: null });
  for (const change of [{ unknown: 1 }, { cost: null }, { manual: -1 }, { probes: undefined }]) {
    assert.deepEqual(edges.estimateEdge({ ...a, ...change }, 'cost', 0, 0), { spend: null, each: null });
  }
  for (const fee of [-1, null, Infinity]) assert.equal(edges.estimateEdge(a, 'cost', 1, fee).each, null);
  const b = { ...a, probes: 4, manual: 0, passes: 3 };
  for (const key of ['cost', 'full']) for (const [suite, probe] of [[0, 0], [0, 0.005], [0.012, 0.05]]) {
    const price = row => edges.estimateEdge(row, key, suite, probe).each;
    assert.equal(1 - price(b) / price(a), savings({ baseline: a, optimized: b }, key, suite, probe));
  }
});

function preview(rows) {
  function element() {
    return {
      children: [],
      append(...nodes) { this.children.push(...nodes); },
      replaceChildren(...nodes) { this.children = nodes; },
      addEventListener(type, fn) { this[type] = fn; },
      querySelector(query) { assert.equal(query, 'tbody'); return this; },
    };
  }
  const html = read('html');
  const ui = Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(m => [m[1], element()]));
  for (const name of ['group', 'pricing', 'repeat']) {
    ui[name].value = html.split('id="' + name + '"')[1].match(/<option value="([^"]+)"/)[1];
  }
  ui.express.checked = true;
  ui.extra.checked = false;
  ui.probe.value = ui.fee.value = '0';
  edges.edgesPage({ getElementById: id => ui[id], createElement: element }, rows);
  return ui;
}
const contents = node => [node.textContent, ...node.children.map(contents)].join(' ');

test('the exercise still works when comparison data is unavailable', () => {
  const ui = preview();
  assert.equal(ui.demo.hidden, false);
  assert.match(ui.verdict.textContent, /still misses/);
  ui.extra.checked = true;
  ui.extra.change();
  assert.match(ui.verdict.textContent, /stops/);
  ui.express.checked = false;
  ui.express.change();
  assert.match(ui.verdict.textContent, /meets all/);
  ui.reset.click();
  assert.equal(ui.cases.children.length, 3);
  assert.match(ui.verdict.textContent, /still misses/);
});

test('missing or partial prices, absent successes and fee controls remain explicit', () => {
  const baseline = { input: 1, output: 1, cacheWrite: 0, cacheRead: 0, passes: 0, attempts: 2, probes: 0, working: 0,
    automatic: 0, manual: 0, calls: 1, cost: 0.01, full: 0.1, unknown: 0 };
  const row = { group: 'all', repeat: 0, baseline, lostFixes: 0, lost: 0, gained: 1,
    optimized: { ...baseline, working: 1, passes: 1, cost: null, unknown: 1 } };
  const ui = preview(Array.from({ length: 30 }, () => ({ ...row, agent: 'codex' })));
  assert.match(contents(ui.tables), /No passes/);
  assert.match(contents(ui.tables), /missing usage/);
  assert.match(contents(ui.tables), /Working fixes · 0 lost · 1 gained/);
  assert.match(contents(ui.tables), /Missing results for Claude Code/);
  ui.fee.value = '';
  ui.fee.input();
  assert.match(contents(ui.tables), /Enter both fees/);
  ui.fee.value = '0';
  ui.probe.value = '-1';
  ui.probe.input();
  assert.match(contents(ui.tables), /Enter both fees/);
});
