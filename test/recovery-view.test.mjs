import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { studyPage } from './reporter-page.mjs';

const script = readFileSync(new URL('../docs/reporter/readback-data.js', import.meta.url), 'utf8');
const readbackReport = JSON.parse(script.match(/^const readbackReport = (.+);$/m)[1]);
const show = report => studyPage('readback', { readbackReport: report });

test('timing analysis uses all automatic repairs at selected prices, leaving the study verdict alone', () => {
  const page = show(readbackReport);
  const table = () => page['recovery-cost'].values();
  const share = () => table()['Share of repair spend'];
  assert.equal(page.recovery.hidden, false);
  assert.deepEqual(share(), ['35.1%', '18.2%']);
  assert.deepEqual(table()['Later model calls'], ['24', '10']);
  assert.deepEqual(table()['Unconfirmed results at that save'], ['2', '2']);
  page.price.value = 'cold';
  page.price.change();
  assert.deepEqual(share(), ['35.6%', '16.6%']);
  page.agent.value = 'claude';
  page.agent.change();
  assert.deepEqual(share(), ['41.0%', '15.1%']);
  page.price.value = 'custom';
  for (const k of ['input', 'output', 'cacheRead', 'cacheWrite', 'checks', 'calls']) page['rate-' + k].value = '0';
  page.price.change();
  assert.deepEqual(share(), ['Undefined', 'Undefined']);
  page['rate-checks'].value = '1';
  page.price.change();
  assert.deepEqual(share(), ['40.0%', '22.5%']); // 16 and 9 of 40 test runs
  page['rate-calls'].value = '1';
  page.price.change();
  assert.deepEqual(share(), ['36.7%', '15.0%']); // 44 and 18 of 120 calls and tests
  page.repeat.value = '2';
  page.repeat.change();
  assert.deepEqual(table()['Estimated cost after that edit'], ['$25.000000', '$10.000000']);
  assert.deepEqual(table()['Repairs affected'], ['4/6', '4/6']);
  assert.match(page.verdict.textContent, /inconclusive/);
  page.workload.value = 'writing';
  page.workload.change();
  assert.equal(page.recovery.hidden, true);
});

test('missing, duplicate or contradictory timings hide the extra panel without discarding task outcomes', () => {
  for (const damage of [
    r => { delete r.recovery; },
    r => { r.recovery.push(r.recovery[4]); },
    r => { r.recovery[4].timing = 'delayed'; },
    r => { r.recovery[4].input = -1; },
    r => { r.recovery[4].checks = 500; },
    r => { r.recovery[4].calls = 0; },
    r => { r.recovery[4].uncredited = 9; },
  ]) {
    const report = structuredClone(readbackReport);
    damage(report);
    const page = show(report);
    assert.equal(page.recovery.hidden, true);
    assert.equal(page.results.hidden, false);
    assert.match(page.verdict.textContent, /missed/);
  }
});
