import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { published } from '../eval/agent/recovery/evidence.mjs';
import { source } from '../eval/agent/recovery/run.mjs';
import { published as examples } from '../eval/agent/example/evidence.mjs';
import { exampleScript } from '../scripts/export-example.mjs';
import { recoveryScript } from '../scripts/export-recovery.mjs';

const script = await source('../../../docs/reporter/recovery-data.js');
const view = await source('../../../docs/reporter/recovery.js');
const page = await source('../../../docs/reporter/recovery.html');
const report = await published();
const dashboard = JSON.parse(script.match(/^const recoveryStudy = (.+);$/m)[1]);

function open(recoveryStudy, other) {
  const element = () => ({
    children: [],
    setAttribute(key, value) { this[key] = value; },
    removeAttribute(key) { delete this[key]; },
    addEventListener(name, render) { this[name] = render; },
    append(child) { this.children.push(child); },
    replaceChildren() { this.children = []; },
    rows() { return this.children.map(r => r.children.map(c => c.textContent)); },
  });
  const ui = Object.fromEntries([...page.matchAll(/ id="([^"]+)"/g)].map(([, id]) => [id, element()]));
  for (const [id, value] of Object.entries({ agent: 'codex', workload: 'code', repeat: '0', fee: '0', cache: 'observed' })) {
    ui[id].value = value;
  }
  ui.dashboard.hidden = true;
  const document = { querySelectorAll: () => [], getElementById: id => ui[id], createElement: element };
  const location = { search: other ? '?study=example' : '' };
  runInNewContext(view, { recoveryStudy, document, location, URLSearchParams, ...other });
  return ui;
}

const dollars = n => n === null ? 'Undefined' : '$' + n.toFixed(6);
test('the three-way view reproduces all frozen prices, matched losses and recovery receipts', async () => {
  assert.equal(await recoveryScript(), script);
  assert.match(page, /src="recovery-data\.js"[\s\S]*src="recovery\.js[^"]*"/);
  assert.doesNotMatch(script, /answer|prompt|request|review|trials|digest|\.local/i);
  checkView(open(dashboard), report);
});

test('the public example uses its own measurements and the practice responses from the host', async () => {
  const script = await source('../../../docs/reporter/example-data.js');
  assert.equal(script, await exampleScript());
  assert.match(page, /src="example-data\.js"[\s\S]*src="recovery\.js/);
  const other = JSON.parse(runInNewContext(script + '\nJSON.stringify({ exampleStudy, practiceSteps })'));
  const ui = open(dashboard, other);
  assert.match(ui.interrupted.textContent, /^Across both repeats, Reminder had 1 interrupted repair\. Example had 1 interrupted repair\./);
  checkView(ui, await examples());
  assert.equal(ui.specific['aria-current'], 'page');
  assert.equal(ui.pairs.rows()[2][0], 'Reminder → Example');
  ui.step.value = '1';
  ui.mode.value = '0';
  ui.step.change();
  assert.match(ui.sample.textContent, /Compare a failing case/);
  ui.mode.value = '1';
  ui.mode.change();
  assert.match(ui.sample.textContent, /Failed public case/);
  assert.ok(open(dashboard, {}).dashboard.hidden);
});

function checkView(ui, report) {
  for (const cache of ['observed', 'cold']) {
    for (const agent of ['codex', 'claude']) {
      for (const workload of ['code', 'extraction', 'classification', 'writing']) {
        for (let repeat = 0; repeat <= 2; repeat++) {
          for (const [key, value] of Object.entries({ agent, workload, repeat, cache })) ui[key].value = String(value);
          ui.repeat.change();
          assert.equal(ui.dashboard.hidden, false);
          assert.equal(ui.trigger.hidden, workload !== 'code');
          assert.equal(ui.control.hidden, workload === 'code');
          const rows = [report, report.counts, report.reminder].map(v => {
            const g = v.results[cache][agent][workload];
            return repeat ? g.byRepeat[repeat - 1] : g;
          });
          const arms = [rows[0].baseline, rows[1].optimized, rows[0].optimized];
          for (const [i, r] of arms.entries()) {
            assert.equal(ui['price-' + i].textContent, dollars(r.costPerSuccess));
            assert.equal(ui['bar-' + i].value, r.first);
            assert.equal(ui['bar-' + i].max, r.attempts);
            if (workload === 'code') assert.equal(ui.events.rows()[2][i + 1], String(r.noteReceived));
          }
          for (const [i, r] of rows.entries()) {
            const [, gained, lost, delta] = ui.pairs.rows()[i];
            assert.deepEqual([gained, lost], [r.gained, r.lost]);
            if (r.savings === null) assert.equal(delta, 'Undefined');
            else assert.ok(Math.abs(Number(delta.slice(0, -1).replace('−', '-')) / 100 - r.savings) <= 0.000501);
          }
        }
      }
    }
  }
}

test('fees bill every suite request once and leave the original study verdict intact', () => {
  const ui = open(dashboard);
  const before = ui.pairs.rows().map(row => row.at(-1));
  const fee = 0.001;
  ui.fee.value = String(fee);
  ui.fee.input();
  for (const [i, arm] of dashboard.codex.code.rounds[0].arms.entries()) {
    const bill = (arm.input + 4 * arm.output + 0.1 * arm.cacheRead + 1.25 * arm.cacheWrite) / 1e6 +
      fee * (arm.manual + arm.attached);
    assert.equal(ui['price-' + i].textContent, dollars(arm.first && !arm.unknownCalls ? bill / arm.first : null));
  }
  assert.deepEqual(ui.pairs.rows().map(row => row.at(-1)), before);
  for (const fee of ['', 'abc', '-0.001', '1001', 'Infinity']) {
    ui.fee.value = fee;
    ui.fee.input();
    assert.equal(ui.comparison.hidden, true);
    assert.equal(ui.invalid.hidden, false);
  }
});

test('incomplete or inconsistent data cannot substitute a different comparison', () => {
  assert.equal(open(undefined).dashboard.hidden, true);
  for (const damage of [
    group => group.rounds.pop(),
    group => group.rounds[1].arms[0].input++,
    group => group.rounds[2].gains[0]++,
    group => group.rounds[0].arms[1].notes++,
    group => group.rounds[0].arms[2].noteReceived = 20,
  ]) {
    const bad = structuredClone(dashboard);
    damage(bad.codex.code);
    const ui = open(bad);
    assert.equal(ui.dashboard.hidden, true);
    assert.equal(ui.fallback.hidden, false);
  }
});

test('separate interruptions withhold only affected prices and fee examples change the comparison', () => {
  const ui = open(dashboard);
  assert.match(ui.interrupted.textContent, /2 interrupted repairs/);
  assert.equal(ui['price-1'].textContent, 'Undefined');
  assert.match(ui.usage.rows()[0][2], /^At least /);
  assert.deepEqual(ui.pairs.rows().map(r => r.at(-1)), ['Met', 'Inconclusive', 'Inconclusive']);
  for (const [id, saving] of [['high', '18.0%'], ['low', '39.8%'], ['free', '48.0%']]) {
    ui[id].click();
    assert.equal(ui.pairs.rows()[0][3], saving);
  }
  ui.agent.value = 'claude';
  ui.agent.change();
  assert.match(ui.interrupted.textContent, /1 interrupted repair\./);
  assert.equal(ui['price-1'].textContent, 'Undefined');
  assert.deepEqual(ui.pairs.rows().map(r => r.at(-1)), ['Missed', 'Inconclusive', 'Inconclusive']);
  ui.repeat.value = '2';
  ui.repeat.change();
  assert.match(ui['price-1'].textContent, /^\$/);
});
