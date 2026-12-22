import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { protocol, source } from '../eval/agent/suite/run.mjs';
import { verify } from '../eval/agent/volume/report.mjs';

// Adapt an earlier public study in memory so the browser can be tested
// independently of this experiment's results. Never export these counts.
const study = await protocol();
const fixture = JSON.parse(await source('evidence.json'));
const rename = t => { t.id = t.id.replace(/^suite-/, 'volume-'); };
study.items.forEach(rename);
for (const block of study.blocks) block.schedule.forEach(rename);
for (const { trials, arm, agent } of fixture.blocks) {
  for (const trial of trials) {
    rename(trial);
    for (const tool of trial.tools ?? []) {
      if (!tool.passes) continue;
      tool.clipped = tool.received && arm === 'baseline' && tool.passes >= 55 && (agent === 'codex' || !tool.ok);
      if (tool.passes >= 55) tool.passes += 144 - 55;
      if (tool.clipped) tool.bytes = 13000;
    }
  }
}
const report = verify(study, fixture);
const read = file => readFileSync(new URL('../docs/reporter/' + file, import.meta.url), 'utf8');
const html = read('index.html');
const script = read('tasks.js');

test('the sample preview copies the short command and leaves the compact preview available', async () => {
  const sample = html.match(/<code id="sample">([^<]+)<\/code>/)[1];
  assert.equal(sample, 'npx --ignore-scripts DattaDhebe/ape reporter --sample');
  assert.match(html, /id="preview">npx --ignore-scripts DattaDhebe\/ape reporter</);
  assert.match(html, /Everyone running <code>npm test<\/code>/);
  assert.match(html, /id="copy-sample" hidden/);
  const button = { hidden: true, addEventListener(event, action) { this[event] = action; } };
  const status = { hidden: true };
  const elements = { sample: { textContent: sample }, 'copy-sample': button, 'sample-status': status };
  const document = { getElementById: id => elements[id] };
  const copied = [];
  runInNewContext(read('view.js'), { document, navigator: { clipboard: { writeText: text => copied.push(text) } } });
  assert.ok(!button.hidden);
  await button.click();
  assert.deepEqual(copied, [sample]);
  assert.ok(!status.hidden && status.textContent === 'Command copied.');
});

function page(volumeReport) {
  const elements = {};
  for (const [, tag, id, attrs] of html.matchAll(/<(\w+)[^>]* id="task-([^"]+)"([^>]*)>/g)) {
    const content = html.split('id="task-' + id + '"')[1].split('</' + tag + '>')[0];
    const el = elements[id] = {
      hidden: attrs.includes('hidden'),
      addEventListener(event, action) { this[event] = action; },
    };
    if (tag === 'input') el.value = attrs.match(/value="([^"]+)"/)[1];
    if (tag === 'select') el.value = content.match(/<option value="([^"]+)"/)[1];
    if (tag !== 'table') continue;
    const cells = Array.from(content.matchAll(/<th scope="col">([^<]+)</g), m => ({ textContent: m[1] }));
    el.tHead = { rows: [{ cells }] };
    const rows = [];
    el.tBodies = [{
      replaceChildren() { rows.length = 0; },
      insertRow() {
        const row = [];
        rows.push(row);
        return {
          setAttribute(name, value) { row[name] = value; },
          append(cell) { row.push(cell); },
          insertCell() { const cell = {}; row.push(cell); return cell; },
        };
      },
    }];
    el.active = () => rows.filter(r => r['aria-current']).map(r => r[0].textContent);
    el.values = () => Object.fromEntries(rows.map(([key, ...values]) =>
      [key.textContent, values.map(c => c.textContent)]));
  }
  const document = { getElementById: id => elements[id.slice(5)], createElement: () => ({}) };
  runInNewContext(script, { document, volumeReport, suiteReport: report, pairedReport: report,
    URLSearchParams, location: { search: '?study=volume' } });
  return elements;
}

test('the large-suite comparison identifies the joint intervention and requires its own report', () => {
  assert.match(html, /src="volume-data\.js" defer>[\s\S]*src="tasks\.js/);
  assert.match(html, /id="task-volume-link" href="\?study=volume#tasks"/);
  assert.match(html, /a42e3ca7681a5a8b11dc8b5d3af333b71ce3666e\/eval\/agent\/volume\/plan\.json/);
  assert.match(html, /ape setup --agent all[\s\S]+first 12 ordinary passes[\s\S]+complete totals/);
  const missing = page();
  assert.ok(!missing.picker.hidden && !missing.fallback.hidden && missing.results.hidden && missing.filters.hidden);
  const ui = page(report);
  for (const part of ['name', 'intro', 'method', 'plan', 'comparison', 'outcome']) assert.ok(!ui['volume-' + part].hidden);
  assert.ok(ui['volume-link'].hidden && ui['suite-name'].hidden && ui['contract-intro'].hidden && ui.breakdown.hidden);
  assert.deepEqual(ui.summary.tHead.rows[0].cells.map(c => c.textContent), ['Measure', 'Standard', 'APE']);
});

const number = n => n.toLocaleString('en-US');
const dollars = n => n === null ? 'Undefined' : '$' + n.toFixed(6);
const saving = n => n === null ? 'Undefined' : (100 * n).toFixed(1).replace('-', '−') + '%';
const passes = r => r.first + '/' + r.attempts;

test('all 72 views separate client clipping, reporter omissions, exact matched passes and both official prices', () => {
  const before = structuredClone(report);
  const ui = page(report);
  const rates = { input: 2, output: 5, cacheRead: 0.4, cacheWrite: 3, calls: 0.002, checks: 0.001 };
  for (const [key, n] of Object.entries(rates)) ui['rate-' + key].value = String(n);
  for (const price of ['observed', 'cold', 'custom']) {
    const band = report.results[price === 'custom' ? 'observed' : price];
    for (const [agent, groups] of Object.entries(band)) {
      for (const [workload, g] of Object.entries(groups)) {
        for (const row of [g, ...g.byRepeat]) {
          ui.price.value = price;
          ui.agent.value = agent;
          ui.workload.value = workload;
          ui.repeat.value = row === g ? 'all' : String(row.repeat);
          ui.repeat.change();
          assert.ok(ui.fallback.hidden && !ui.results.hidden);
          const summary = ui.summary.values(), reports = ui.reports.values(), subsets = ui.subsets.values();
          const lines = ui['volume-lines'].values(), prices = ui['volume-prices'].values();
          const pair = fn => [row.baseline, row.optimized].map(fn);
          const custom = r => (r.input * 2 + r.cacheRead * 0.4 + r.output * 5 + r.cacheWrite * 3) / 1e6 +
            (r.checks * 0.001 + r.calls * 0.002);
          assert.deepEqual(summary['First passes'], pair(passes));
          assert.deepEqual(summary['Failed tasks'], pair(r => number(r.attempts - r.first)));
          assert.deepEqual(summary['Passed only in this setup'], [number(row.lost), number(row.gained)]);
          assert.deepEqual(summary['First-pass accuracy'], pair(r => (r.firstAccuracy * 100).toFixed(1) + '%'));
          assert.deepEqual(summary['Estimated cost per pass'], pair(r => dollars(
            price === 'custom' && r.first ? custom(r) / r.first : r.costPerSuccess)));
          assert.deepEqual(summary['Known spend'], pair(r => dollars(price === 'custom' ? custom(r) : r.variableCost)));
          assert.deepEqual(reports['Test tool calls'], pair(r => number(r.checks)));
          assert.deepEqual(reports['Reports showing failures'], pair(r => number(r.failed)));
          assert.deepEqual(reports['Received without clipping'], pair(r => number(r.delivered - r.clipped)));
          assert.deepEqual(reports['Clipped by the client'], pair(r => number(r.clipped)));
          assert.deepEqual(reports['Report bytes before clipping'], pair(r => number(r.reportBytes)));
          assert.deepEqual(lines['Passes in test totals'], pair(r => number(r.lines)));
          assert.deepEqual(lines['Pass lines omitted by APE'], ['0', number(row.optimized.eligibleLines)]);
          assert.deepEqual(lines['Pass lines from reporter'], pair(r => number(r.lines - r.omitted)));
          assert.deepEqual(ui.usage.values()['All tokens'], pair(r => number(r.input + r.output + r.cacheRead + r.cacheWrite)));
          assert.deepEqual(ui.usage.values()['All tool reply bytes'], pair(r => number(r.bytes)));
          assert.deepEqual(subsets[workload === 'code' ? '146 tests' : '144 passed'], pair(r => passes(r.split.green)));
          assert.deepEqual(subsets[workload === 'code' ? '8 tests' : '6 passed'], pair(r => passes(r.split.focus)));
          if (workload !== 'code') assert.deepEqual(subsets['144 passed, 1 failed'], pair(r => passes(r.split.mixed)));
          for (const key of ['Both', '1', '2']) {
            assert.deepEqual(prices[key], ['observed', 'cold'].map(p => {
              const original = report.results[p][agent][workload];
              return saving((key === 'Both' ? original : original.byRepeat[Number(key) - 1]).savings);
            }));
          }
          assert.deepEqual(ui['volume-prices'].active(), [row === g ? 'Both' : String(row.repeat)]);
        }
      }
    }
  }
  assert.deepEqual(report, before);
});

test('the dashboard flags individual losses, missing charges and controls without large reports', () => {
  const ui = page(report);
  ui.workload.value = 'writing';
  ui.workload.change();
  assert.match(ui['volume-outcome'].textContent, /lost 2/);
  assert.match(ui.verdict.textContent, /lost at least one matched first pass/);
  const partial = structuredClone(fixture);
  const t = partial.blocks[0].trials[0];
  partial.blocks[0].trials[0] = { id: t.id, status: 'unmetered', problem: 'no-final', calls: [] };
  const interrupted = page(verify(study, partial));
  assert.equal(interrupted.change.textContent, 'Undefined');
  assert.match(interrupted.verdict.textContent, /inconclusive.*could not be priced.*interruption/);
  assert.match(interrupted['volume-outcome'].textContent, /spend is unknown/);
  assert.deepEqual(interrupted.usage.values()['Unverified calls'], ['1', '0']);
  const small = structuredClone(report);
  for (const band of Object.values(small.results)) {
    const group = band.codex.code;
    for (const row of [group, ...group.byRepeat]) {
      row.inconclusive = true;
      row.meetsTarget = false;
      Object.assign(row.optimized, { eligibleLines: 0, omitted: 0, lines: 8 * row.optimized.delivered });
    }
  }
  assert.match(page(small).verdict.textContent, /inconclusive.*above 12 passes/);
});

test('missing or inconsistent counts never borrow an older study or produce a partial comparison', () => {
  for (const change of [
    g => { delete g.baseline.clipped; }, g => { g.optimized.clipped = 1; },
    g => { g.optimized.omitted++; }, g => { g.baseline.omitted = 1; },
    g => { delete g.baseline.split.green; }, g => { g.byRepeat.pop(); },
    g => { g.lost++; }, g => { g.byRepeat[0].baseline.delivered = 0; },
  ]) {
    const broken = structuredClone(report);
    change(broken.results.cold.codex.code);
    const ui = page(broken);
    assert.ok(ui.results.hidden && !ui.fallback.hidden);
  }
});
