import assert from 'node:assert/strict';
import test from 'node:test';
import { readText } from '../eval/run.mjs';
import { protocol, source } from '../eval/agent/status/run.mjs';
import { verify } from '../eval/agent/status/report.mjs';
import { compare } from '../eval/agent/status/matched.mjs';
import { statusScript } from '../scripts/export-status.mjs';

const study = await protocol();
const data = JSON.parse(await source('evidence.json'));
const { results } = verify(study, data);
const close = (a, b) => assert.ok(Number.isFinite(a) && Math.abs(a - b) < 1e-11);
const read = path => readText(new URL('../' + path, import.meta.url));

test('the status results dashboard uses the complete verified scorecards', async () => {
  assert.equal(await read('docs/reporter/status-data.js'), await statusScript());
  const html = await read('docs/reporter/index.html');
  assert.match(html, /id="preview">npx --ignore-scripts DattaDhebe\/ape reporter</);
  assert.match(html, /id="pinned">npx --ignore-scripts github:DattaDhebe\/ape#[a-f0-9]{40} reporter</);
  assert.match(html, /src="status-data\.js[^"]*"/);
  assert.match(html, /src="tasks\.js[^"]*"/);
});

test('all 144 attempts reconcile to the estimated spend including failed tasks, checks and follow-ups', () => {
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
            assert.equal(row.checks, checks.length);
            const opening = rows.some(t => !t.calls.length) ? null : rows.reduce((n, t) => {
              const c = t.calls[0];
              return n + c.input + c.cacheRead + c.cacheWrite;
            }, 0);
            assert.equal(row.initialInput, opening);
            assert.equal(row.writes, rows.flatMap(t => t.tools ?? []).filter(a => a.tool === 'write_file' && a.ok).length);
            assert.equal(row.notes, rows.reduce((sum, t) => sum + (t.notes ?? 0), 0));
            assert.equal(row.reminded, rows.filter(t => t.notes).length);
            assert.ok(row.notes <= row.writes);
            assert.ok(!row.notes || arm === 'optimized' && name === 'code');
            const seen = checks.filter(t => t.received);
            assert.equal(row.delivered, seen.length);
            assert.equal(row.failed, seen.filter(t => !t.ok).length);
            assert.equal(row.reportBytes, seen.reduce((sum, t) => sum + t.bytes, 0));
            const requested = rows.filter(t => !study.items.find(item => item.id === t.id).inline);
            assert.equal(row.requested, requested.filter(t => t.tools?.some(a => a.received)).length);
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
        assert.equal(t.pass, t.status === 'complete' && t.grade && (item.inline || t.tools.some(a => a.received)));
        continue;
      }
      const saved = a => a.tool === 'write_file' && a.ok;
      const index = t.tools.findIndex(saved);
      const fail = t.tools.slice(0, index).some(a => a.received && !a.ok);
      const pass = t.tools.slice(t.tools.findLastIndex(saved) + 1).some(a => a.received && a.ok);
      assert.equal(t.pass, t.status === 'complete' && t.executable && index >= 0 && pass &&
        (Number(t.id.at(-1)) % 2 === 0 || fail));
    }
  }
});

test('reject manipulated exposure counts and unmatched decisions', () => {
  const change = (arm, eligible, apply) => {
    const copy = structuredClone(data);
    const row = copy.blocks.filter(b => b.arm === arm).flatMap(b => b.trials)
      .find(t => t.status !== 'unmetered' && eligible(t));
    assert.ok(row);
    apply(row);
    return copy;
  };
  for (const n of [1, null, -1, 0.1, 99]) {
    assert.throws(() => verify(study, change('baseline', () => true, t => { t.notes = n; })));
  }
  assert.throws(() => verify(study, change('optimized', t => !t.id.includes('-code-'), t => { t.notes = 1; })));
  const noNotes = structuredClone(data);
  for (const b of noNotes.blocks) for (const t of b.trials) if (t.notes) t.notes = 0;
  const neutral = verify(study, noNotes);
  for (const groups of Object.values(neutral.results.observed)) {
    assert.ok(groups.code.inconclusive && !groups.code.meetsTarget);
    assert.ok(groups.code.byRepeat.every(r => r.inconclusive && !r.meetsTarget));
  }
  assert.deepEqual(neutral.qualifies, { codex: false, claude: false });
});

test('pairing is by task and repeat and every sensitivity run omits exactly one whole project', async () => {
  const { report, sensitivity } = await compare();
  assert.equal(sensitivity.length, 18 * 2 * 2);
  for (const [price, band] of Object.entries(report.results)) {
    for (const [agent, groups] of Object.entries(band)) {
      for (const [workload, g] of Object.entries(groups)) {
        const take = (arm, round) => data.blocks.filter(b => b.agent === agent && b.arm === arm &&
          (!round || round === b.repeat)).flatMap(b => b.trials.filter(t => t.id.startsWith('suite-' + workload + '-'))
          .map(t => ({ ...t, key: t.id + '/' + b.repeat })));
        for (const row of [g, ...g.byRepeat]) {
          const round = row === g ? undefined : row.repeat;
          for (const [arm, opponent] of [['baseline', 'optimized'], ['optimized', 'baseline']]) {
            const others = new Set(take(opponent, round).filter(t => t.pass).map(t => t.key));
            assert.equal(row[arm].only, take(arm, round).filter(t => t.pass && !others.has(t.key)).length);
          }
        }
        const omissions = sensitivity.filter(v => v.agent === agent && v.price === price && v.workload === workload);
        assert.equal(new Set(omissions.map(v => v.omitted)).size, g.baseline.attempts / 2);
        for (const { omitted, savings, passes } of omissions) {
          const costs = ['baseline', 'optimized'].map((arm, i) => {
            const sample = take(arm).filter(t => t.id !== omitted);
            assert.equal(sample.length, g[arm].attempts - 2);
            assert.equal(passes[i], sample.filter(t => t.pass).length);
            if (!passes[i] || sample.some(t => t.status === 'unmetered')) return null;
            const removed = take(arm).filter(t => t.id === omitted).flatMap(t => t.calls)
              .reduce((n, c) => n + c.extraCost + (c.input + 4 * c.output +
                (price === 'observed' ? 0.1 * c.cacheRead + 1.25 * c.cacheWrite : c.cacheRead + c.cacheWrite)) / 1e6, 0);
            return (g[arm].variableCost - removed) / passes[i];
          });
          if (!costs[0] || costs[1] === null) assert.equal(savings, null);
          else close(savings, 1 - costs[1] / costs[0]);
        }
      }
    }
  }
});

test('the public decision withholds interrupted costs and limits the two wins to their workloads', async () => {
  const trials = data.blocks.flatMap(b => b.trials);
  assert.equal(trials.flatMap(t => t.calls).length, 439);
  assert.equal(trials.filter(t => t.status === 'limit').length, 5);
  const unfinished = trials.filter(t => t.status === 'unmetered');
  assert.deepEqual(unfinished.map(t => [t.problem, t.calls.length, t.notes]), [['no-final', 5, null]]);
  const { report, sensitivity } = await compare();
  assert.deepEqual(report.qualifies, { codex: false, claude: false });
  for (const { codex, claude } of Object.values(report.results)) {
    for (const g of Object.values(claude)) {
      assert.ok(!g.meetsTarget && g.inconclusive);
      assert.ok(!g.byRepeat[1].meetsTarget && g.byRepeat[1].inconclusive);
    }
    assert.equal(claude.code.optimized.costPerSuccess, null);
    assert.equal(claude.code.savings, null);
    assert.equal(codex.classification.savings, null);
    assert.ok(!codex.code.meetsTarget);
    assert.equal(codex.code.baseline.only, 1);
    assert.equal(codex.code.optimized.only, 4);
    for (const key of ['extraction', 'writing']) {
      const g = codex[key];
      for (const row of [g, ...g.byRepeat]) {
        assert.ok(row.meetsTarget && !row.inconclusive && row.savings >= 0.5);
        assert.equal(row.baseline.only, 0);
        assert.equal(row.optimized.notes, 0);
      }
      assert.ok(sensitivity.filter(t => t.agent === 'codex' && t.workload === key)
        .every(t => t.savings >= 0.5 && t.passes[1] >= t.passes[0]));
    }
  }
});
