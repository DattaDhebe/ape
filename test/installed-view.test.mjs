import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { verify } from '../eval/agent/installed/verify.mjs';

const read = file => readFileSync(new URL('../docs/accept/' + file, import.meta.url), 'utf8');
const html = read('index.html');
const script = read('installed.js');

// Exercise the actual scoring and export shape without using any stored
// responses, fixtures, or published outcomes. A retry recovers a wrong
// fenced value for one client, which must prevent qualification.
function sample({ zero = false, controls = 0 } = {}) {
  const items = ['extraction', 'code', 'writing', 'classification'].flatMap(workload =>
    Array.from({ length: workload === 'extraction' ? 16 : 5 }, (_, i) => ({
      id: workload + i, workload, request: 'Return only a JSON object with key fruit.', i,
    })));
  const rates = { input: 1, cacheRead: 0.1, cacheWrite: 1.25, output: 4 };
  const plan = { agents: { codex: 'one', claude: 'two' }, rates, uses: 200, repeats: 2 };
  const blocks = Object.keys(plan.agents).flatMap(agent => [1, 2].map(repeat =>
    ({ agent, repeat, schedule: repeat === 1 ? items : [...items].reverse() })));
  const study = { plan, blocks, items, planSha256: 'demo', selection: { eligible: 8, other: 0, controls } };
  const data = { planSha256: 'demo', blocks: [], reviews: [] };
  for (const { agent, repeat, schedule } of blocks) {
    const call = (raw, changed = false, object = false, retry = false) => ({
      input: (agent === 'codex' ? 5100 : 2400) + 5 * repeat, output: 21 + repeat,
      cacheRead: retry ? 800 : 0, cacheWrite: 0, extraCost: 0, raw, object, changed, delivered: raw || changed,
    });
    const trials = schedule.map(({ id, workload, i }) => {
      if (workload === 'extraction') {
        const changed = i >= 5 && i < 12;
        const raw = !zero && i < 3;
        const first = call(raw, changed, i < 5 || i >= 14);
        if (i === 11) first.delivered = false;
        const calls = [first];
        if (!first.object) {
          const pass = i < 8 || i === 12 || (agent === 'claude' && i === 11);
          calls.push(call(pass, false, true, true));
        }
        return { id, calls };
      }
      const success = workload !== 'code' && i < repeat + 1;
      const trial = { id, calls: [call(success)] };
      if (workload === 'writing') {
        trial.review = data.reviews.length;
        data.reviews.push(Array(3).fill(success ? '1111' : '1011'));
      }
      return trial;
    });
    data.blocks.push({ agent, repeat, trials });
  }
  const original = verify(study, data);
  for (const b of data.blocks) {
    for (const t of b.trials) {
      if (!/^extraction[4-8]$/.test(t.id)) continue;
      for (const c of t.calls) {
        c.changed = false;
        c.delivered = c.raw;
      }
    }
  }
  const guarded = verify({ ...study, selection: { ...study.selection, eligible: 3 } }, data);
  return { original, guarded: {
    ...guarded, declined: 5, guardedErrors: 0, originalErrors: 3, planSha256: 'a'.repeat(64),
  } };
}

function mount(data) {
  const node = () => ({
    children: [], append(child) { this.children.push(child); },
    replaceChildren() { this.children = []; },
    addEventListener(event, fn) { this[event] = fn; },
  });
  const elements = new Map([...html.matchAll(/id="([^"]+)"([^>]*)>/g)].map(([, id, attrs]) =>
    [id, { ...node(), hidden: attrs.includes('hidden') }]));
  for (const [, id, body] of html.matchAll(/<select id="([^"]+)">([\s\S]+?)<\/select>/g)) {
    elements.get(id).value = body.match(/value="([^"]+)"/)[1];
  }
  const source = data === undefined ? '' : 'const installedReport = ' + JSON.stringify(data) + ';\n';
  runInNewContext(source + script, { document: { getElementById: id => elements.get(id), createElement: node } });
  const get = key => elements.get('installed-' + key);
  const change = (id, value) => { get(id).value = value; get(id).change(); };
  const table = id => Object.fromEntries(get(id).children.map(({ children: [label, ...cells] }) =>
    [label.textContent, cells.map(c => String(c.textContent))]));
  return { get, change, table, previous: elements.get('stats') };
}

test('the coding guide study has a local, independent and accessible comparison', () => {
  assert.match(html, /src="installed-data\.js" defer>[\s\S]*src="installed\.js" defer>/);
  assert.match(html, /href="#installed"/);
  assert.match(html, /id="installed-results" hidden/);
  assert.match(html, /id="installed-summary" role="status" aria-atomic="true"/);
  assert.doesNotMatch(script, /innerHTML|localStorage|sessionStorage|fetch\(/);
  const { get, previous } = mount(sample());
  assert.ok(get('fallback').hidden && !get('results').hidden);
  assert.equal(get('policy').value, 'guarded');
  assert.match(get('checks').textContent, /3\/16 extractions.*0\/30 extra coding controls/);
  assert.equal(previous.children.length, 0);
  for (const id of ['one', 'retry', 'other']) {
    assert.ok(get(id).children.length && get(id).children.every(row => row.children[0].scope === 'row'));
  }
});

for (const policy of ['guarded', 'original']) test(policy + ' filter separates first-pass spend from retries for both clients, prices and repeats', () => {
  const data = sample();
  const report = data[policy];
  assert.deepEqual(report.enabled, { codex: true, claude: false });
  const { get, change, table } = mount(data);
  change('policy', policy);
  assert.match(get('checks').textContent, policy === 'original' ? /8\/16 extractions.*3\/30 extra/ : /3\/16 extractions.*0\/30 extra/);
  const money = n => n == null ? 'Undefined' : '$' + n.toFixed(6);
  const passes = a => a.first + '/' + a.attempts;
  for (const agent of ['codex', 'claude']) {
    change('agent', agent);
    for (const price of ['observed', 'full']) {
      change('price', price);
      const groups = report.results[agent][price];
      for (const repeat of ['all', '1', '2']) {
        change('repeat', repeat);
        assert.ok(get('fallback').hidden && !get('results').hidden);
        const row = key => repeat === 'all' ? groups[key] : groups[key].byRepeat[Number(repeat) - 1];
        for (const [id, key] of [['one', 'extraction'], ['retry', 'retry']]) {
          const view = row(key), stats = table(id);
          const pair = f => ['baseline', 'optimized'].map(arm => String(f(view[arm], arm)));
          const savings = (1 - view.optimized.costPerSuccess / view.baseline.costPerSuccess) * 100;
          assert.equal(get(id === 'one' ? 'change' : 'retry-change').textContent,
            Math.abs(savings).toFixed(1) + '% ' + (savings > 0 ? 'lower' : 'higher') + ' cost per pass');
          assert.deepEqual(stats['First passes'], pair(passes));
          assert.deepEqual(stats['First-pass rate'], pair(a => (a.firstAccuracy * 100).toFixed(1) + '%'));
          assert.deepEqual(stats['Total spend'], pair(a => money(a.variableCost)));
          assert.deepEqual(stats['Cost per pass'], pair(a => money(a.costPerSuccess)));
          assert.deepEqual(stats['Model calls'], pair(a => a.calls));
          assert.deepEqual(stats['Fences removed'], pair(a => a.changed));
          assert.deepEqual(stats['Wrong after removal'], pair(a => a.stillWrong));
          if (id === 'one') {
            assert.equal(stats['Total spend'][0], stats['Total spend'][1]);
            assert.equal(stats['Total tokens'][0], stats['Total tokens'][1]);
            assert.equal(stats.Retries, undefined);
          } else {
            assert.deepEqual(stats['Eventual passes'], pair(a => a.success + '/' + a.attempts));
            assert.deepEqual(stats.Retries, pair(a => a.calls - a.attempts));
            assert.deepEqual(stats['Retry spend'], pair((a, arm) => money(a.variableCost - row('extraction')[arm].variableCost)));
          }
        }
        const retry = row('retry');
        assert.ok(get('outcome').textContent.includes('avoided ' + (retry.baseline.calls - retry.optimized.calls)));
        assert.ok(get('outcome').textContent.includes('lost ' + retry.lost));
        assert.equal(get('decision').textContent.includes('met the study criteria'), data.guarded.enabled[agent]);
        for (const [label, key] of [['Functions', 'code'], ['Classification', 'classification'], ['Writing', 'writing']]) {
          const a = row(key).baseline;
          assert.deepEqual(table('other')[label], [passes(a), money(a.variableCost), money(a.costPerSuccess)]);
        }
      }
    }
  }
});

test('the original result alone cannot support the stricter filter, even with cheaper retries', () => {
  const data = sample();
  data.guarded.enabled.codex = false;
  data.guarded.guardedErrors = 1;
  const { get, change } = mount(data);
  assert.match(get('checks').textContent, /1\/30 extra coding controls/);
  assert.match(get('decision').textContent, /missed the study criteria/);
  change('policy', 'original');
  assert.match(get('checks').textContent, /cannot qualify on its own/);
  assert.match(get('decision').textContent, /missed the study criteria/);
});

test('undefined costs and false selections cannot qualify the launcher', () => {
  const run = mount(sample({ zero: true }));
  assert.match(run.get('change').textContent, /undefined/);
  assert.equal(run.table('one')['Cost per pass'][0], 'Undefined');
  assert.match(run.get('decision').textContent, /inconclusive/);
  const failed = mount(sample({ controls: 1 }));
  assert.match(failed.get('checks').textContent, /1\/40/);
  assert.match(failed.get('decision').textContent, /missed the study criteria/);
});

test('missing or inconsistent results keep the comparison hidden without changing the earlier study', () => {
  const base = sample();
  const invalid = [undefined, null, {}, base.original, { original: base.original }, { guarded: base.guarded }];
  for (const mutate of [
    r => { delete r.guarded.selection; },
    r => { r.guarded.selection.controls = 1; },
    r => { r.guarded.declined = 7; },
    r => { r.original.enabled.codex = false; },
    r => { r.guarded.guardedErrors = 1; },
    r => { r.guarded.results.codex.full.extraction.byRepeat.pop(); },
    r => { r.original.results.codex.observed.retry.optimized.calls++; },
    r => { r.guarded.results.codex.observed.writing.lost = 1; },
    r => { r.original.results.codex.full.code.optimized.costPerSuccess = 0; },
    r => { r.guarded.results.codex.observed.extraction.savings = 0.98; },
    r => { delete r.guarded.results.codex.full.classification; },
  ]) {
    const report = structuredClone(base);
    mutate(report);
    invalid.push(report);
  }
  for (const report of invalid) {
    const { get, previous } = mount(report);
    assert.ok(!get('fallback').hidden && get('results').hidden);
    assert.equal(previous.children.length, 0);
  }
});
