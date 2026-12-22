import test from 'node:test';
import assert from 'node:assert/strict';
import { readText } from '../eval/run.mjs';
import { protocol, source } from '../eval/agent/rows/run.mjs';
import { verify } from '../eval/agent/rows/report.mjs';
import { browserResults } from '../scripts/export-rows.mjs';

const study = await protocol();
const data = JSON.parse(await source('evidence.json'));
const report = verify(study, data);
const near = (a, b) => assert.ok(Number.isFinite(a) && Math.abs(a - b) < 1e-11);

test('the demo uses verified results and excludes response data', async () => {
  const js = await readText(new URL('../docs/rows/results.js', import.meta.url));
  assert.equal(js, await browserResults());
  assert.doesNotMatch(js, /"answer"|"request"|"rubric"|"files"|"reviews"|"tools"/);
  const tamper = structuredClone(data);
  tamper.blocks[0].trials[0].answer = 'private';
  assert.throws(() => verify(study, tamper));
  const short = structuredClone(data);
  short.blocks[1].trials.pop();
  assert.throws(() => verify(study, short));
});

test('both price assumptions count all 128 sessions including failures and internal retries', () => {
  assert.equal(data.blocks.flatMap(b => b.trials).length, 128);
  for (const [price, band] of Object.entries(report.results)) {
    const rates = price === 'observed' ? study.plan.rates : { input: 1, cacheRead: 1, cacheWrite: 1, output: 4 };
    for (const [agent, groups] of Object.entries(band)) for (const [name, g] of Object.entries(groups)) {
      for (const section of [g, ...g.byRepeat]) {
        for (const arm of ['baseline', 'optimized']) {
          const rows = data.blocks.filter(b => b.agent === agent && b.arm === arm &&
            (section === g || b.repeat === section.repeat)).flatMap(b => b.trials)
            .filter(t => t.id.startsWith('rows-' + name + '-'));
          const a = section[arm];
          const calls = rows.flatMap(t => t.calls);
          const cost = calls.reduce((s, c) => s + c.extraCost +
            (c.input * rates.input + c.cacheRead * rates.cacheRead + c.cacheWrite * rates.cacheWrite +
              c.output * rates.output) / 1e6, 0);
          const pass = rows.filter(t => t.pass).length;
          assert.equal(a.attempts, rows.length);
          assert.equal(a.calls, calls.length);
          assert.equal(a.first, pass);
          assert.equal(a.success, pass);
          assert.equal(a.firstAccuracy, pass / rows.length);
          assert.equal(a.eventualAccuracy, pass / rows.length);
          assert.equal(a.setup, 0);
          near(a.variableCost, cost);
          if (pass && !rows.some(t => t.status === 'unmetered')) near(a.costPerSuccess, cost / pass);
          else assert.equal(a.costPerSuccess, null);
          if (name === 'code') for (const t of rows.filter(t => t.pass)) {
            const last = t.tools.findLastIndex(a => a.tool === 'write_file' && a.ok);
            assert.ok(t.executable && last >= 0 && t.tools.slice(last + 1).some(a => a.tool === 'check' && a.ok && a.received));
          }
        }
        const { baseline: a, optimized: b } = section;
        if (a.costPerSuccess && b.costPerSuccess !== null) near(section.savings, 1 - b.costPerSuccess / a.costPerSuccess);
        else assert.equal(section.savings, null);
        if (b.first < a.first || b.executable < a.executable || section.savings < 0.3 ||
            b.split.flat.first < a.split.flat.first || b.split.nested.first < a.split.nested.first) {
          assert.equal(section.meetsTarget, false);
        }
      }
    }
  }
});
