import assert from 'node:assert/strict';
import test from 'node:test';
import { protocol, source } from '../eval/agent/compact/run.mjs';
import { verify } from '../eval/agent/compact/report.mjs';
import { breakdown, groupOf } from '../eval/agent/compact/impact.mjs';

const study = await protocol();
const data = JSON.parse(await source('evidence.json'));
const { results } = verify(study, data);
const close = (a, b) => assert.ok(Number.isFinite(a) && Math.abs(a - b) < 1e-11);

test('matched pairs include unchanged and misrouted sessions without losing cache or output costs', () => {
  assert.equal(groupOf({ calls: [], topic: null }, 'code'), 'unknown');
  assert.equal(groupOf({ calls: [{}], topic: null }, 'code'), 'unchanged');
  assert.equal(groupOf({ calls: [{}], topic: 'code' }, 'code'), 'matched');
  assert.equal(groupOf({ calls: [{}], topic: 'code' }, 'writing'), 'wrong');
  const parts = breakdown(study, data);
  for (const [agent, groups] of Object.entries(results.observed)) {
    for (const [name, group] of Object.entries(groups)) {
      const rows = parts.filter(p => p.agent === agent && p.workload === name);
      for (const arm of ['baseline', 'optimized']) {
        const sum = field => rows.reduce((s, p) => s + p[arm][field], 0);
        const all = group[arm];
        for (const key of ['attempts', 'first', 'calls']) assert.equal(sum(key), all[key]);
        assert.equal(sum('missing'), all.unknownCalls);
        close(sum('known'), all.variableCost);
        close(sum('output'), all.output * study.plan.rates.output / 1e6);
        const first = data.blocks.filter(b => b.agent === agent && b.arm === arm)
          .flatMap(b => b.trials.filter(t => t.id.startsWith('compact-' + name + '-')).map(t => t.calls[0]))
          .filter(Boolean);
        assert.equal(sum('firstTokens'), first.reduce((n, c) => n + c.input + c.cacheRead + c.cacheWrite, 0));
        assert.equal(sum('cachedFirst'), first.reduce((n, c) => n + c.cacheRead, 0));
        close(sum('firstInput'), first.reduce((n, c) => n + (c.input + 0.1 * c.cacheRead + 1.25 * c.cacheWrite) / 1e6, 0));
        close(sum('laterInput'), all.variableCost - sum('firstInput') - sum('output'));
      }
      assert.equal(rows.find(p => p.role === 'wrong')?.baseline.attempts ?? 0, group.optimized.wrong);
      assert.equal(rows.filter(p => ['matched', 'wrong'].includes(p.role)).reduce((n, p) => n + p.baseline.attempts, 0),
        group.optimized.shown);
    }
  }
});

test('all Compact sessions and failures are priced exactly once at both input prices', () => {
  assert.equal(data.blocks.flatMap(b => b.trials).length, 160);
  for (const [price, band] of Object.entries(results)) {
    const unit = price === 'observed' ? study.plan.rates : { input: 1, cacheRead: 1, cacheWrite: 1, output: 4 };
    for (const [agent, groups] of Object.entries(band)) {
      for (const [name, group] of Object.entries(groups)) {
        for (const section of [group, ...group.byRepeat]) {
          for (const arm of ['baseline', 'optimized']) {
            const entries = data.blocks.filter(b => b.agent === agent && b.arm === arm &&
              (section === group || b.repeat === section.repeat)).flatMap(b => b.trials)
              .filter(row => row.id.startsWith('compact-' + name + '-'));
            const paid = entries.flatMap(t => t.calls);
            const passed = entries.filter(t => t.pass).length;
            const spend = paid.reduce((sum, c) => sum + c.extraCost +
              (c.input * unit.input + c.cacheRead * unit.cacheRead + c.cacheWrite * unit.cacheWrite +
                c.output * unit.output) / 1e6, 0);
            const row = section[arm];
            assert.equal(row.calls, paid.length);
            assert.equal(row.shown, entries.filter(t => t.topic).length);
            assert.equal(row.wrong, entries.filter(t => t.topic && t.topic !== name).length);
            assert.equal(row.missedSource, name === 'code' ? 0 :
              entries.filter(t => Number(t.id.at(-1)) > 2 && !t.consulted).length);
            assert.equal(row.attempts, entries.length);
            assert.equal(row.setup, 0);
            assert.equal(row.first, passed);
            assert.equal(row.success, passed);
            close(row.firstAccuracy, passed / entries.length);
            close(row.eventualAccuracy, passed / entries.length);
            close(row.variableCost, spend);
            if (passed && !entries.some(t => t.status === 'unmetered')) close(row.costPerSuccess, spend / passed);
            else assert.equal(row.costPerSuccess, null);
          }
          const before = section.baseline.costPerSuccess, after = section.optimized.costPerSuccess;
          if (before && after) close(section.savings, 1 - after / before);
          else assert.equal(section.savings, null);
        }
      }
    }
  }
});

test('the pass count includes the requested source or final check and normal delivery', () => {
  for (const { trials } of data.blocks) {
    for (const trial of trials) {
      if (trial.status === 'unmetered') continue;
      const complete = trial.status === 'complete';
      const id = Number(trial.id.at(-1));
      if (trial.id.includes('-code-')) {
        const save = trial.tools.findLastIndex(a => a.tool === 'write_file' && a.ok);
        const tested = trial.tools.slice(save + 1).some(a => a.tool === 'check' && a.ok);
        assert.equal(trial.pass, complete && save >= 0 && trial.executable && (id % 2 === 0 || tested));
      } else {
        assert.equal(trial.pass, complete && trial.grade && (id <= 2 || trial.consulted));
      }
    }
  }
});

test('pooled passes reconcile to matched gains and losses including the unchanged requests', () => {
  for (const [agent, groups] of Object.entries(results.observed)) {
    for (const [name, group] of Object.entries(groups)) {
      for (const view of [group, ...group.byRepeat]) {
        const before = new Map();
        const after = new Map();
        for (const b of data.blocks.filter(b => b.agent === agent && (view === group || view.repeat === b.repeat))) {
          for (const t of b.trials.filter(t => t.id.startsWith('compact-' + name + '-'))) {
            (b.arm === 'baseline' ? before : after).set(b.repeat + '/' + t.id, Boolean(t.pass));
          }
        }
        assert.equal(before.size, view.baseline.attempts);
        assert.equal(after.size, view.optimized.attempts);
        assert.deepEqual(new Set(before.keys()), new Set(after.keys()));
        const gains = [...after].filter(([k, pass]) => pass && !before.get(k)).length;
        const losses = [...after].filter(([k, pass]) => !pass && before.get(k)).length;
        assert.equal(view.optimized.gained, gains);
        assert.equal(view.optimized.lost, losses);
        assert.equal(view.baseline.first + gains - losses, view.optimized.first);
      }
    }
  }
});
