import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { published } from '../eval/agent/warm-path/report.mjs';
import { source, protocol } from '../eval/agent/warm-path/run.mjs';
import { build } from '../scripts/export-warm-path.mjs';
import { summarize } from '../savings/periods.mjs';

const read = async name => (await readFile(new URL('../' + name, import.meta.url), 'utf8')).replaceAll('\r\n','\n');
const base = 'docs/languages/warm-path';
const { script, attempts, report } = await build();
const html = await read(base + '.html');
const browser = await read(base + '.js');
const { trials, display, rates } = await published();

test('public pages and the per-attempt CSV contain only the expected counts, charges and grades', async () => {
  assert.equal(await read(base + '-data.js'), script);
  assert.equal(await read(base + '.csv'), attempts);
  assert.equal(await source('results.md'), report);
  assert.match(html, /connect-src 'none'/);
  assert.doesNotMatch(script + browser, /fetch\(|localStorage|sessionStorage|sendBeacon|innerHTML/);
  const text = script + attempts + report + await source('evidence.json');
  assert.doesNotMatch(text, /\.agent-local|"(?:answer|request|content|expected|reference|rubric|path|home)"\s*:/);
  for (const t of (await protocol()).items) assert.ok(!text.includes(t.request));
  const [header, ...lines] = attempts.trimEnd().split('\n');
  const keys = header.split(',');
  assert.equal(lines.length, 288);
  assert.equal(trials.length, lines.length);
  for (const [i, line] of lines.entries()) {
    const t = trials[i], c = t.call;
    const parts = line.split(',');
    assert.equal(parts.length, keys.length);
    const row = Object.fromEntries(keys.map((k,j) => [k, parts[j]]));
    assert.deepEqual([row.client, +row.round, row.id, row.workload, row.language, row.setup],
      [t.agent, t.repeat, t.id, t.workload, t.language, t.arm]);
    assert.equal(row.first_pass, row.final_pass);
    assert.equal(+row.first_pass, Number(t.first));
    if (!c) {
      assert.equal(row.usd + row.full_input_usd, '');
      continue;
    }
    assert.deepEqual([+row.input, +row.cache_read, +row.cache_write, +row.output, +row.extra_usd],
      [c.input, c.cacheRead, c.cacheWrite, c.output, c.extraCost]);
    const price = (read, write) => ((c.input + read*c.cacheRead + write*c.cacheWrite + 4*c.output) / 1e6 +
      c.extraCost).toFixed(8);
    assert.equal(row.usd, price(0.1,1.25));
    assert.equal(row.full_input_usd, price(1,1));
  }
});

function load() {
  const element = () => ({
    children: [], value: '', textContent: '',
    setAttribute(key, value) { this[key] = value; },
    addEventListener(key, fn) { this[key] = fn; },
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
  });
  const ui = {};
  for (const [, id] of html.matchAll(/\bid="([^"]+)"/g)) {
    assert.ok(!ui[id]);
    ui[id] = element();
  }
  for (const [, id, first] of html.matchAll(/<select id="([^"]+)"><option value="([^"]+)"/g)) ui[id].value = first;
  ui.price.value = '10';
  const document = { createElement: element, getElementById: id => ui[id] };
  runInNewContext(script + '\n' + browser, { document });
  return ui;
}

const fmt = n => n === null ? '—' : '$' + n.toFixed(7);

test('README and project goal show the same before and after figures at both cache prices', async () => {
  const markdown = await Promise.all(['README.md','GOAL.md'].map(read));
  const full = { ...rates, cacheRead: rates.input, cacheWrite: rates.input };
  const price = (stats, r) => ((stats.input * r.input + stats.cacheRead * r.cacheRead +
    stats.cacheWrite * r.cacheWrite + stats.output * r.output) / 1e6 + stats.extraCost) / stats.success;
  for (const agent of ['codex', 'claude']) {
    const { baseline: a, optimized: b } = display.rows.find(r => r.agent === agent && r.from === 'baseline' &&
      r.to === 'optimized' && r.language === 'all' && r.workload === 'all' && !r.repeat);
    const change = r => {
      const percent = 100 * (price(b, r) / price(a, r) - 1);
      return Math.abs(percent).toFixed(2) + '% ' + (percent > 0 ? 'higher' : 'lower');
    };
    const cells = [agent === 'codex' ? 'Codex' : 'Claude Code', a.first + ' → ' + b.first,
      a.tokens.toLocaleString('en-US') + ' → ' + b.tokens.toLocaleString('en-US'),
      fmt(price(a, rates)) + ' → ' + fmt(price(b, rates)), change(rates), change(full)];
    for (const page of markdown) assert.ok(page.includes(cells.join(' | ')));
  }
});

test('all 360 filters and both price presets reconcile to individual calls and matched outcomes', () => {
  const ui = load();
  assert.equal(display.rows.length, 360);
  const seen = new Set();
  for (const r of display.rows) {
    for (const id of ['agent','language','workload','repeat']) ui[id].value = String(r[id]);
    ui.comparison.value = r.from + '-' + r.to;
    ui.comparison.change();
    seen.add([r.agent, r.language, r.workload, r.repeat, r.from, r.to].join('/'));
    const match = trials.filter(t => t.agent === r.agent && (r.language === 'all' || t.language === r.language) &&
      (r.workload === 'all' || t.workload === r.workload) && (!r.repeat || t.repeat === r.repeat));
    const arms = [r.from, r.to].map(arm => match.filter(t => t.arm === arm));
    const ids = arms.map(ts => ts.filter(t => t.first).map(t => t.repeat + '/' + t.id));
    const lost = ids[0].filter(k => !ids[1].includes(k)).length;
    const gained = ids[1].filter(k => !ids[0].includes(k)).length;
    assert.ok(ui.pairs.textContent.includes(lost + ' lost') && ui.pairs.textContent.includes(gained + ' pass'));
    for (const price of [0,10,47,100]) {
      if (price === 10) ui.discount.click();
      else if (price === 100) ui.full.click();
      else { ui.price.value = String(price); ui.price.input(); }
      assert.equal(+ui.price.value, price);
      const prices = [];
      for (const [i, list] of arms.entries()) {
        const sum = key => list.reduce((n, t) => n + (t.call?.[key] ?? 0), 0);
        const uses = ['input','cacheRead','cacheWrite','output'].map(sum);
        const tokens = uses.reduce((a,b) => a+b);
        const spend = list.every(t => t.call) ?
          (uses[0] + uses[1] * (price / 100) + uses[2]*1.25 + uses[3]*4) / 1e6 + sum('extraCost') : null;
        const passes = ids[i].length;
        const perSuccess = spend !== null && passes ? spend / passes : null;
        prices.push(perSuccess);
        const cells = ui.ledger.children.map(tr => tr.children[i+1].textContent);
        assert.deepEqual(Array.from(cells), [passes + ' / ' + list.length, passes + ' / ' + list.length,
          String(list.length - passes), (100*passes/list.length).toFixed(1)+'%', tokens.toLocaleString('en-US'),
          fmt(spend), fmt(perSuccess)]);
        assert.equal(ui['cost-bars'].children[2*i+1].hidden, perSuccess === null);
        for (const [j,total] of uses.entries()) {
          const cell = ui.usage.children[j].children[i+1];
          assert.equal(cell.children[0].children[0].textContent, total.toLocaleString('en-US'));
          assert.equal(cell.children[1].value, total);
        }
      }
      assert.equal(ui.headline.textContent === 'Change undefined', r.interrupted || !prices[0] || prices[1] === null);
      if (price === 10 || price === 100) {
        assert.equal(ui.warning.textContent.includes('no defined savings'), r.undefinedRound);
        if (!r.undefinedRound) assert.equal(ui.warning.textContent.includes('rounds disagree'),
          price === 10 ? r.inconsistent : r.fullInconsistent);
      }
    }
  }
  assert.equal(seen.size, 360);
});

test('the live session, week and month price the real trial attempts at both input rates', () => {
  for (const client of ['codex','claude']) for (const arm of ['baseline','installed','optimized']) {
    const selected = trials.filter(t => t.agent === client && t.arm === arm);
    const at = Date.now();
    const events = selected.flatMap((t, i) => {
      const ids = { session: client, task: i + 1, attempt: 1, at };
      return [{ ...ids, kind: t.call ? 'usage' : 'unknown', usage: t.call },
        { ...ids, kind: t.first ? 'pass' : 'fail' }];
    });
    const { periods } = summarize(events, { now: at, rates });
    const sums = selected.reduce((v,t) => {
      if (t.call) {
        const c = t.call;
        v.observed += (c.input + 0.1*c.cacheRead + 1.25*c.cacheWrite + 4*c.output)/1e6 + c.extraCost;
        v.full += (c.input + c.cacheRead + c.cacheWrite + 4*c.output)/1e6 + c.extraCost;
      } else v.unknown++;
      return v;
    }, { observed: 0, full: 0, unknown: 0 });
    const passes = selected.filter(t => t.first).length;
    const cost = n => sums.unknown || !passes ? null : Number((n/passes).toFixed(12));
    for (const { quality: q } of Object.values(periods)) {
      assert.equal(q.tasks, 48);
      assert.equal(q.first, passes);
      assert.equal(q.passed, passes);
      assert.equal(q.costPerSuccess, cost(sums.observed));
      assert.equal(q.fullInputPerSuccess, cost(sums.full));
    }
  }
});
