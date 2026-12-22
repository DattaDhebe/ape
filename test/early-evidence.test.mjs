import assert from 'node:assert/strict';
import test from 'node:test';
import { readText } from '../eval/run.mjs';
import { protocol, source } from '../eval/agent/early/run.mjs';
import { testTiming } from '../profiles/test-request.mjs';
import { verify } from '../eval/agent/early/report.mjs';
import { earlyScript } from '../scripts/export-early.mjs';

const study = await protocol();
const data = JSON.parse(await source('evidence.json'));
const { results } = verify(study, data);
const close = (a, b) => assert.ok(Number.isFinite(a) && Math.abs(a - b) < 1e-11);
const read = path => readText(new URL('../' + path, import.meta.url));

test('the early results dashboard uses the complete verified scorecards', async () => {
  assert.equal(await read('docs/reporter/early-data.js'), await earlyScript());
  const html = await read('docs/reporter/index.html');
  assert.match(html, /id="preview">npx --ignore-scripts DattaDhebe\/ape reporter</);
  assert.match(html, /id="pinned">npx --ignore-scripts github:DattaDhebe\/ape#[a-f0-9]{40} reporter</);
  assert.match(html, /src="early-data\.js[^"]*"/);
  assert.match(html, /src="tasks\.js[^"]*"/);
});

test('all 144 attempts reconcile to the cash estimates including failed tasks, checks and follow-ups', () => {
  assert.equal(data.blocks.flatMap(b => b.trials).length, 144);
  for (const [price, band] of Object.entries(results)) {
    const unit = price === 'observed' ? study.plan.rates : { input: 1, cacheRead: 1, cacheWrite: 1, output: 4 };
    for (const [agent, groups] of Object.entries(band)) {
      for (const [name, group] of Object.entries(groups)) {
        for (const section of [group, ...group.byRepeat]) {
          for (const arm of ['baseline', 'optimized']) {
            const rows = data.blocks.filter(b => b.agent === agent && b.arm === arm &&
              (section === group || b.repeat === section.repeat)).flatMap(b => b.trials)
              .filter(t => t.id.startsWith('suite-' + name + '-'));
            const paid = rows.flatMap(t => t.calls);
            const passed = rows.filter(t => t.pass).length;
            const spend = paid.reduce((sum, c) => sum + c.extraCost +
              (c.input * unit.input + c.cacheRead * unit.cacheRead + c.cacheWrite * unit.cacheWrite +
                c.output * unit.output) / 1e6, 0);
            const row = section[arm];
            assert.equal(row.calls, paid.length);
            assert.equal(row.attempts, rows.length);
            assert.equal(row.first, passed);
            assert.equal(row.success, passed);
            assert.equal(row.setup, 0);
            close(row.firstAccuracy, passed / rows.length);
            close(row.eventualAccuracy, passed / rows.length);
            close(row.variableCost, spend);
            if (passed && !rows.some(t => t.status === 'unmetered')) close(row.costPerSuccess, spend / passed);
            else assert.equal(row.costPerSuccess, null);
            const checks = rows.flatMap(t => t.tools ?? []).filter(t => t.tool === 'check');
            const eligible = rows.filter(t => testTiming(study.items.find(i => i.id === t.id).request));
            const initial = rows.filter(t => t.early).map(t => t.early);
            const ran = arm === 'optimized' ? eligible.length : 0;
            assert.equal(row.earlyRuns, ran);
            assert.equal(row.early, initial.length);
            assert.equal(row.manual, checks.length);
            assert.equal(row.checks, checks.length + ran);
            const seen = checks.filter(t => t.received);
            assert.equal(row.delivered, seen.length + initial.length);
            assert.equal(row.failed, seen.filter(t => !t.ok).length + initial.filter(t => t.failed).length);
            assert.equal(row.reportBytes, [...seen, ...initial].reduce((sum, t) => sum + t.bytes, 0));
            const requested = rows.filter(t => !study.items.find(item => item.id === t.id).inline);
            assert.equal(row.requested, requested.filter(t => t.early || t.tools?.some(a => a.received)).length);
          }
          const before = section.baseline.costPerSuccess, after = section.optimized.costPerSuccess;
          if (before && after) close(section.savings, 1 - after / before);
          else assert.equal(section.savings, null);
        }
      }
    }
  }
});

test('only a completed task with the requested evidence passes, including failed-run analysis', () => {
  for (const { trials } of data.blocks) {
    for (const t of trials) {
      if (t.status === 'unmetered') continue;
      const item = study.items.find(s => s.id === t.id);
      if (!item.file) {
        assert.equal(t.pass, t.status === 'complete' && t.grade && (item.inline || !!t.early || t.tools.some(a => a.received)));
        continue;
      }
      const saved = a => a.tool === 'write_file' && a.ok;
      const index = t.tools.findIndex(saved);
      const fail = t.early?.timing === 'before' || t.tools.slice(0, index).some(a => a.received && !a.ok);
      const pass = t.tools.slice(t.tools.findLastIndex(saved) + 1).some(a => a.received && a.ok);
      assert.equal(t.pass, t.status === 'complete' && t.executable && index >= 0 && pass &&
        (Number(t.id.at(-1)) % 2 === 0 || fail));
    }
  }
});
