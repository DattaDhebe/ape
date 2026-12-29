import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { build } from '../scripts/export-label-hook.mjs';
import { published } from '../eval/agent/label-hook/report.mjs';
import { coverage, silentCost } from '../eval/agent/label-hook/coverage.mjs';
import { protocol, source } from '../eval/agent/label-hook/run.mjs';
import { singleLabel, reminder } from '../profiles/label-hook.mjs';
import { choiceRequest } from '../profiles/choice-request.mjs';

const read = async file => (await readFile(new URL('../' + file, import.meta.url), 'utf8')).replaceAll('\r\n', '\n');
const base = 'docs/languages/label-hook';
const { script, results, attempts } = await build();
const { trials, display } = await published();
const study = await protocol();
const { items, controls } = study;
const html = await read(base + '.html');
const browser = await read(base + '.js');

test('only anonymous attempt counters reach the dashboard and CSV', async () => {
  assert.equal(await read(base + '-data.js'), script);
  assert.equal(await read(base + '.csv'), attempts);
  assert.equal(await source('results.md'), results);
  assert.match(html, /connect-src 'none'/);
  assert.doesNotMatch(browser + script, /innerHTML|fetch\(|localStorage|sessionStorage|sendBeacon|process\.stdin/);
  for (const data of [script, results, attempts, await source('evidence.json'), await source('previous.json')]) {
    assert.doesNotMatch(data, /\.agent-local|"(?:answer|request|expected|path|content|arguments|labels)"\s*:/);
    for (const t of [...items, ...controls]) assert.ok(!data.includes(t.request));
  }
  const [header, ...records] = attempts.trimEnd().split('\n');
  assert.equal(records.length, 192);
  assert.equal(trials.length, 192);
  const fields = header.split(',');
  for (const [i, line] of records.entries()) {
    const data = line.split(',');
    assert.equal(data.length, fields.length);
    const entry = Object.fromEntries(fields.map((key, j) => [key, data[j]]));
    const t = trials[i];
    assert.deepEqual([entry.client, entry.id, entry.language, entry.setup, Number(entry.round), entry.outcome],
      [t.agent, t.id, t.language, t.arm, t.repeat, t.grade]);
    assert.equal(Number(entry.reminder), Number(t.selected));
    assert.equal(Number(entry.first_pass), Number(t.first));
    assert.equal(entry.first_pass, entry.final_pass);
    const base = t.input + 4 * t.output;
    assert.equal(entry.known_usd, ((base + 0.1 * t.cacheRead + 1.25 * t.cacheWrite) / 1e6).toFixed(8));
    assert.equal(entry.known_full_usd, ((base + t.cacheRead + t.cacheWrite) / 1e6).toFixed(8));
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
  ui.request.defaultValue = ui.request.value = html.match(/<textarea[^>]*>([^<]+)<\/textarea>/)[1];
  const document = { createElement: element, getElementById: id => ui[id] };
  runInNewContext(script + '\n' + browser, { document });
  return ui;
}

test('both browser selectors agree with Node on every independent case', async () => {
  const ui = load();
  const second = async name => JSON.parse(await source('../choice-screen/' + name + '.json'));
  assert.ok(ui.preview.textContent.includes(reminder));
  for (const t of [...items, ...controls, ...await second('requests'), ...await second('controls')]) {
    ui.request.value = t.request;
    ui.request.input();
    assert.equal(ui.preview.textContent.includes(reminder), singleLabel(t.request));
    assert.equal(ui.candidate.textContent.startsWith('Matched'), choiceRequest(t.request));
  }
  ui.reset.click();
  assert.equal(ui.request.value, ui.request.defaultValue);
  assert.ok(ui.preview.textContent.includes(reminder));
});

test('all 48 filter combinations account for all calls, wrong choices and failures', () => {
  const ui = load();
  assert.equal(display.eligible, false);
  assert.equal(display.rows.length, 48);
  for (const row of display.rows) {
    for (const field of ['agent', 'language', 'repeat', 'price']) ui[field].value = String(row[field]);
    ui.language.change();
    assert.ok(ui.pairs.textContent.includes(row.gained + ' pass'));
    assert.ok(ui.pairs.textContent.includes(row.lost + ' lost'));
    assert.ok(ui.pairs.textContent.includes(row.selected + ' of '));
    const without = row.baseline.attempts - row.selected;
    assert.ok(ui.silent.textContent.includes(without + ' pairs'));
    const spends = [];
    for (const [i, arm] of ['baseline', 'optimized'].entries()) {
      const selected = trials.filter(t => t.arm === arm && t.agent === row.agent &&
        (row.language === 'all' || row.language === t.language) && (!row.repeat || row.repeat === t.repeat));
      const sum = key => selected.reduce((n, t) => n + Number(t[key]), 0);
      const passes = sum('first');
      const cells = table => ui[table].children.map(r => r.children[i + 1].textContent);
      const [first, final, tokens, spend, perPass] = cells('ledger');
      assert.equal(first, passes + ' / ' + selected.length);
      assert.equal(final, first);
      const total = sum('input') + sum('cacheRead') + sum('cacheWrite') + sum('output');
      assert.equal(tokens, total.toLocaleString('en-US'));
      const full = row.price === 'full';
      const cost = (sum('input') + sum('cacheRead') * (full ? 1 : 0.1) +
        sum('cacheWrite') * (full ? 1 : 1.25) + sum('output') * 4) / 1e6;
      assert.equal(spend, '$' + cost.toFixed(7));
      assert.equal(perPass, passes && !row[arm].unknown ? '$' + (cost / passes).toFixed(7) : '—');
      const bars = ui.ledger.children.map(r => r.children[i + 1].children[0]);
      assert.equal(bars[0].value, passes);
      assert.equal(bars[4].value, row[arm].costPerSuccess);
      const silent = selected.filter(t => !singleLabel(items.find(x => x.id === t.id).request));
      assert.equal(silent.length, without);
      const amount = silent.reduce((n, t) => n + t.input + t.cacheRead * (full ? 1 : 0.1) +
        t.cacheWrite * (full ? 1 : 1.25) + t.output * 4, 0) / 1e6;
      spends.push('$' + amount.toFixed(7));
      assert.equal(cells('usage')[0], String(sum('calls')));
      const failures = cells('failures').map(Number);
      assert.deepEqual(failures, ['wrong', 'wrappedCorrect', 'wrappedWrong', 'other', 'incomplete']
        .map(key => selected.filter(t => t.grade === key).length));
      assert.equal(passes + failures.reduce((a, b) => a + b, 0), selected.length);
    }
    assert.ok(ui.silent.textContent.includes(spends.join(' → ')));
  }
});

test('public summaries match the ledger and distinguish observed costs from hypothetical recoveries', async () => {
  const readme = (await read('README.md')).split('### Does a reminder help agents return one label?')[1].split('### ')[0];
  const goal = (await read('GOAL.md')).split('### Automatic reminders for single labels')[1].split('### ')[0];
  const method = await source('README.md');
  for (const v of coverage(study, trials)) {
    const row = display.rows.find(r => r.agent === v.agent && !r.repeat && r.language === 'all' && r.price === 'observed');
    const { baseline: a, optimized: b } = row;
    assert.equal(v.active.attempts, row.selected);
    assert.equal(v.silent.attempts, a.attempts - row.selected);
    assert.equal(v.active.first + v.silent.first, a.first);
    assert.equal(v.active.withHook + v.silent.withHook, b.first);
    assert.equal(v.recoverable, 2);
    const hypothetical = (100 * (1 - a.first / (a.first + 2))).toFixed(2) + '%';
    assert.ok(method.includes(hypothetical) && goal.includes(hypothetical) && results.includes(hypothetical));
    const pair = fn => [a, b].map(fn).join(' → ');
    const expected = [pair(x => x.first), pair(x => x.tokens.toLocaleString('en-US')),
      pair(x => '$' + x.costPerSuccess.toFixed(7)), (-100 * row.savings).toFixed(2) + '% higher'].join(' | ');
    for (const page of [readme, goal]) assert.ok(page.includes(expected));
    const missing = trials.map(t => t.arm === 'baseline' ? { ...t, status: 'unmetered' } : t);
    assert.equal(silentCost(study, missing, row).before, null);
  }
});
