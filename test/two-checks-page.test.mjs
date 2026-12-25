import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { score } from '../eval/agent/score.mjs';

const view = file => readFileSync(new URL('../docs/reporter/' + file, import.meta.url), 'utf8');
const html = view('two-checks.html');
const script = view('two-checks.js');
const workloads = ['code', 'extraction', 'classification', 'writing'];

// Exercise the deferred script against the real element IDs and select defaults.
function render(data) {
  class Element {
    textContent = '';
    children = [];
    append(child) { this.children.push(child); }
    replaceChildren() { this.children = []; }
    setAttribute(name, value) { this[name] = value; }
    addEventListener(name, handler) { this[name] = handler; }
  }
  const nodes = {};
  for (const [tag, id] of html.matchAll(/<[^>]*\bid="([^"]+)"[^>]*>/g)) {
    assert.ok(!Object.hasOwn(nodes, id), 'Duplicate ID ' + id);
    const node = nodes[id] = new Element();
    node.hidden = tag.includes(' hidden');
    if (tag.startsWith('<select')) node.value = html.split(tag)[1].match(/<option value="([^"]+)"/)[1];
  }
  const document = { getElementById: id => nodes[id], createElement: () => new Element() };
  runInNewContext(script, { document, apeTwoChecks: data });
  return nodes;
}

// Only synthetic sessions. Use the public scorer for pooled and repeat costs.
function mockReport() {
  const results = { observed: {}, cold: {} };
  for (const [band, agents] of Object.entries(results)) {
    for (const agent of ['codex', 'claude']) {
      agents[agent] = {};
      for (const [index, name] of workloads.entries()) {
        const ids = ['one', 'two'];
        const rates = { input: 1, output: 4, cacheRead: band === 'cold' ? 1 : 0.1, cacheWrite: band === 'cold' ? 1 : 1.25 };
        const rows = [];
        for (const repeat of [1, 2]) for (const arm of ['baseline', 'optimized']) for (const id of ids) {
          const first = id === 'one' || repeat === 1 && arm === 'optimized';
          rows.push({ repeat, arm, id, first, success: first, extraCost: 0,
            input: (index + 1) * 100 + (agent === 'codex' ? 40 : 80), output: 25 * repeat,
            cacheRead: arm === 'baseline' ? 500 : 100, cacheWrite: 10 });
        }
        const group = score({ ids, repeats: 2, uses: 200, rates, setup: { baseline: 0, optimized: 0 } }, rows);
        for (const row of [group, ...group.byRepeat]) {
          row.gained = row.optimized.first - row.baseline.first;
          row.lost = 0;
          for (const side of [row.baseline, row.optimized]) {
            const automatic = name === 'code' && side === row.optimized;
            Object.assign(side, { calls: 10, unknownCalls: 0, statuses: { limit: 0, exit: 0 },
              executable: 1, manual: 2, attached: Number(automatic), seen: Number(automatic),
              requestedEarly: Number(automatic), savedChecks: automatic ? 2 : 0, savedSeen: Number(automatic),
              laterSaves: 1, after: 1, strict: 1, inlinePassed: 1, consulted: 1, filePassed: 1 });
          }
        }
        agents[agent][name] = group;
      }
    }
  }
  return { results, qualifies: { codex: false, claude: true } };
}

test('loads local scripts in order and keeps the evidence link available without data', () => {
  assert.match(html, /src="two-checks-data.js" defer><\/script>\s*<script src="two-checks.js" defer>/);
  assert.match(html, /github.com\/DattaDhebe\/ape\/tree\/main\/eval\/agent\/two-checks/);
  assert.doesNotMatch(html, /(?:src|rel="stylesheet" href)="https?:/);
  assert.doesNotMatch(script, /innerHTML|fetch\(|XMLHttpRequest/);
  assert.match(view('two-checks.css'), /@media/);
  const page = render();
  assert.equal(page.dashboard.hidden, true);
  assert.equal(page.fallback.hidden, false);
});

test('every agent, workload, repeat and input price renders the selected estimates and check activity', () => {
  const data = mockReport();
  const page = render(data);
  assert.equal(page.dashboard.hidden, false);
  assert.equal(page.fallback.hidden, true);
  const select = (id, value) => { page[id].value = value; page[id].change(); };
  for (const [band, agents] of Object.entries(data.results)) {
    select('cache', band);
    assert.ok(page.pricing.textContent.includes('cache reads ' + (band === 'cold' ? '$1.00' : '$0.10')));
    for (const [agent, groups] of Object.entries(agents)) {
      select('agent', agent);
      assert.ok(page.overall.textContent.includes(agent === 'codex' ? 'Codex did not establish' : 'Claude Code met'));
      for (const [name, group] of Object.entries(groups)) {
        select('workload', name);
        assert.equal(page['manual-note'].hidden, name !== 'code');
        assert.equal(page['runs-1'].textContent, name === 'code' ? '5' : '2');
        assert.equal(page['runs-0'].textContent, '2');
        assert.equal(page.activity.children.length, name === 'code' ? 10 : 4);
        for (const row of [group, ...group.byRepeat]) {
          select('repeat', String(row.repeat ?? 0));
          assert.equal(page.rounds.children.length, 3);
          assert.equal(page.rounds.children[row.repeat ?? 0]['aria-current'], 'true');
          assert.equal(page.rounds.children.filter(r => r['aria-current']).length, 1);
          for (const [i, side] of [row.baseline, row.optimized].entries()) {
            assert.equal(page['price-' + i].textContent, '$' + side.costPerSuccess.toFixed(5));
            assert.equal(page['bar-' + i].value, side.first);
            assert.equal(page['bar-' + i].max, side.attempts);
            const total = side.input + side.output + side.cacheRead + side.cacheWrite;
            assert.equal(page['tokens-' + i].textContent, total.toLocaleString('en-US'));
          }
          assert.ok(page.change.textContent.includes((100 * row.savings).toFixed(1) + '% lower'));
          assert.equal(page['token-change'].hidden, false);
          assert.match(page['token-change'].textContent, /% lower/);
        }
      }
    }
  }
});

test('zero successes and missing bills suppress comparisons, while regressions and caveats remain visible', () => {
  const data = mockReport();
  const group = data.results.observed.codex.code;
  Object.assign(group.baseline, { first: 0, firstAccuracy: 0, success: 0, costPerSuccess: null });
  Object.assign(group.optimized, { unknownCalls: 1, costPerSuccess: null });
  Object.assign(group, { savings: null, inconclusive: true, reasons: ['Zero successful tasks in an arm.', 'Missing charge.'] });
  Object.assign(group.byRepeat[1], { lost: 1, savings: -0.08, meetsTarget: false, reasons: ['A matched first pass was lost.'] });
  const page = render(data);
  assert.equal(page.change.textContent, 'Cost comparison unavailable');
  assert.equal(page.verdict.textContent, 'Inconclusive');
  assert.match(page.reasons.textContent, /no successful tasks.*Missing charge/);
  assert.equal(page['token-change'].hidden, true);
  assert.equal(page['price-0'].textContent, 'Undefined');
  assert.equal(page['price-1'].textContent, 'Undefined');
  assert.match(page['tokens-1'].textContent, /^≥ /);
  assert.match(page.usage.children.at(-1).children[2].textContent, /^≥ /);
  page.repeat.value = '2';
  page.repeat.change();
  assert.match(page.change.textContent, /8.0% higher/);
  assert.match(page.matched.textContent, /lost 1/);
  assert.equal(page.verdict.textContent, 'Target missed');
  assert.doesNotMatch(page.basis.textContent, /lower bounds/);
});
