import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

import { compare } from '../eval/agent/status/matched.mjs';

const read = file => readFileSync(new URL('../docs/reporter/' + file, import.meta.url), 'utf8');
const html = read('index.html');
const script = read('tasks.js');

// Run the actual view against the IDs, headings and defaults in the page.
function page(statusReport, search = '?study=status', other) {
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
          setAttribute() {},
          append(cell) { row.push(cell); },
          insertCell() { const cell = {}; row.push(cell); return cell; },
        };
      },
    }];
    el.values = () => Object.fromEntries(rows.map(([key, ...values]) =>
      [key.textContent, values.map(c => c.textContent)]));
  }
  const document = { getElementById: id => elements[id.slice(5)], createElement: () => ({}) };
  runInNewContext(script, { document, statusReport, suiteReport: other, earlyReport: other,
    URLSearchParams, location: { search } });
  return elements;
}

const { report } = await compare();

test('the save reminder page requires its own complete data and rejects impossible delivery counts', () => {
  const missing = page(undefined, '?study=status', report);
  assert.ok(!missing.picker.hidden && !missing.fallback.hidden && missing.results.hidden);
  for (const adjust of [
    r => { delete r.initialInput; },
    r => { r.notes = r.writes + 1; },
    r => { r.reminded = r.notes + 1; },
    r => { r.notes = -1; },
    r => { r.only = r.first + 1; },
  ]) {
    const copy = structuredClone(report);
    adjust(copy.results.observed.codex.code.optimized);
    const ui = page(copy);
    ui.agent.value = 'codex';
    ui.workload.value = 'code';
    ui.agent.change();
    assert.ok(!ui.fallback.hidden && ui.results.hidden);
  }
});

test('save reminder dashboard reconciles passes, charges and delivery for both clients and every repeat', () => {
  const ui = page(report);
  assert.ok(ui['suite-name'].hidden && !ui['status-name'].hidden && !ui['status-method'].hidden);
  const rates = { input: 2, output: 7, cacheRead: 0.3, cacheWrite: 3, calls: 0.0005, checks: 0.001 };
  for (const [key, value] of Object.entries(rates)) ui['rate-' + key].value = String(value);
  const usd = v => v === null ? 'Undefined' : '$' + v.toFixed(6);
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
          assert.ok(!ui.results.hidden && ui.fallback.hidden);
          const summary = ui.summary.values(), usage = ui.usage.values(), tools = ui.reports.values();
          const pair = format => [row.baseline, row.optimized].map(format);
          assert.deepEqual(summary['Passed only in this setup'], pair(r => String(r.only)));
          assert.deepEqual(summary['First passes'], pair(r => r.first + '/' + r.attempts));
          assert.deepEqual(summary['Estimated cost per pass'], pair(r => {
            if (price !== 'custom') return usd(r.costPerSuccess);
            const fee = r.extraCost + r.calls * 0.0005 + r.checks * 0.001;
            const spent = fee + (r.input * 2 + r.output * 7 + r.cacheRead * 0.3 + r.cacheWrite * 3) / 1e6;
            return usd(!r.first || r.unknownCalls ? null : spent / r.first);
          }));
          assert.deepEqual(usage['Opening input tokens'], pair(r => r.initialInput?.toLocaleString('en-US') ?? 'Unknown'));
          if (workload === 'code') {
            assert.deepEqual(tools['Save reminders received'], pair(r => String(r.notes)));
            assert.deepEqual(tools['Sessions with a reminder'], pair(r => String(r.reminded)));
            assert.deepEqual(tools['Successful saves'], pair(r => String(r.writes)));
          } else assert.ok(!('Successful saves' in tools));
          const met = Object.values(report.results).every(b => b[agent][workload].meetsTarget &&
            !b[agent][workload].inconclusive);
          assert.equal(ui.verdict.textContent.includes('met the target'), met);
        }
      }
    }
  }
});
