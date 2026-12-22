import assert from 'node:assert/strict';
import test from 'node:test';
import { readText } from '../eval/run.mjs';
import { published } from '../eval/agent/installed/evidence.mjs';
import { protocol, source } from '../eval/agent/installed/protocol.mjs';
import { verify } from '../eval/agent/installed/verify.mjs';
import { installedJSON, wantsObject } from '../profiles/installed-json.mjs';
import { installedScript } from '../scripts/export-installed.mjs';

const study = await protocol();
const data = JSON.parse(await source('results.json'));
const report = verify(study, data);
const items = new Map(study.items.map(t => [t.id, t]));
const trials = data.blocks.flatMap(({ agent, repeat, trials }) =>
  trials.map(t => ({ ...t, agent, repeat, workload: items.get(t.id).workload })));
const count = (rows, predicate) => rows.filter(predicate).length;
const close = (a, b) => assert.ok(Number.isFinite(a) && Math.abs(a - b) < 1e-11, a + ' vs ' + b);

test('the installed comparison uses all 124 shared responses and only recorded parser retries', () => {
  assert.equal(data.planSha256, study.planSha256);
  assert.equal(study.plan.uses, 200);
  assert.equal(trials.length, 124);
  assert.equal(new Set(trials.map(t => [t.agent, t.repeat, t.id].join('/'))).size, 124);
  const ids = study.items.map(t => t.id);
  for (const { repeat, trials } of data.blocks) {
    assert.deepEqual(trials.map(t => t.id), repeat === 1 ? ids : [...ids].reverse());
  }
  for (const t of trials) {
    const extract = t.workload === 'extraction';
    assert.equal(t.calls.length, extract && !t.calls[0].object ? 2 : 1);
    for (const [i, c] of t.calls.entries()) {
      const tokens = c.input + c.cacheRead + c.cacheWrite;
      assert.ok(c.input > 0 && c.output > 0 && tokens + c.output < 12288);
      assert.ok(tokens >= (t.agent === 'codex' ? 4096 : 1000));
      if (!i) assert.equal(c.cacheRead, 0);
      assert.equal(c.cacheWrite, 0);
      assert.equal(c.extraCost, 0);
      if (extract && c.raw) assert.ok(c.object);
      if (c.changed) assert.ok(extract && wantsObject(items.get(t.id).request) && !c.raw && !c.object);
      else assert.equal(c.raw, c.delivered);
      if (t.workload === 'writing') {
        const votes = data.reviews[t.review];
        assert.equal(votes.length, 3);
        assert.equal(c.raw, [0, 1, 2, 3].every(i => count(votes, v => v[i] === '1') >= 2));
      }
    }
  }
});

test('controls and other tasks keep their original replies, including fenced JSON', async () => {
  const controls = JSON.parse(await source('controls.json'));
  const other = study.items.filter(t => t.workload !== 'extraction');
  assert.equal(controls.length, 40);
  assert.equal(other.length, 15);
  const example = '\x60\x60\x60json\n{"count":7}\n\x60\x60\x60';
  for (const request of [...controls, ...other.map(t => t.request)]) {
    assert.equal(wantsObject(request), false);
    assert.equal(installedJSON(request, example), example);
  }
  assert.deepEqual(report.selection, {
    controls: 0, other: 0, eligible: count(study.items, t => wantsObject(t.request)),
  });
});

// A parser accepts a well-formed object even when its values are incorrect.
// A removed fence guarantees syntax only. Neither consumer gets an answer key.
function consumer(rows, filtered, retry) {
  return rows.map(({ calls }) => {
    const valid = calls[0].object || (filtered && calls[0].changed);
    const paid = retry && !valid ? calls : calls.slice(0, 1);
    const key = filtered ? 'delivered' : 'raw';
    return { paid, first: paid[0][key], success: paid.at(-1)[key], changed: filtered && paid.at(-1).changed };
  });
}

function reconcile(view, rows, full) {
  const paid = rows.flatMap(t => t.paid);
  const spend = paid.reduce((total, c) => total + c.extraCost + (c.input + 4 * c.output +
    (full ? c.cacheRead + c.cacheWrite : 0.1 * c.cacheRead + 1.25 * c.cacheWrite)) / 1e6, 0);
  const first = count(rows, t => t.first), success = count(rows, t => t.success);
  assert.equal(view.calls, paid.length);
  assert.equal(view.attempts, rows.length);
  assert.equal(view.first, first);
  assert.equal(view.success, success);
  assert.equal(view.changed, count(rows, t => t.changed));
  assert.equal(view.stillWrong, count(rows, t => t.changed && !t.success));
  close(view.firstAccuracy, first / rows.length);
  close(view.eventualAccuracy, success / rows.length);
  for (const k of ['input', 'output', 'cacheRead', 'cacheWrite', 'extraCost']) {
    assert.equal(view[k], paid.reduce((total, c) => total + c[k], 0));
  }
  assert.equal(view.setup, 0);
  close(view.variableCost, spend);
  close(view.projectedCost, spend * 200 / rows.length);
  if (success) close(view.costPerSuccess, spend / success);
  else assert.equal(view.costPerSuccess, null);
}

test('all agents, prices and repeats charge each applicable call once, including failures', () => {
  for (const agent of ['codex', 'claude']) {
    let eligible = !report.selection.controls && !report.selection.other;
    for (const band of ['observed', 'full']) {
      const groups = report.results[agent][band];
      for (const key of ['code', 'writing', 'classification', 'extraction', 'retry']) {
        const retry = key === 'retry', workload = retry ? 'extraction' : key;
        const group = groups[key];
        assert.deepEqual(group.byRepeat.map(r => r.repeat), [1, 2]);
        const thresholds = [];
        for (const view of [group, ...group.byRepeat]) {
          const rows = trials.filter(t => t.agent === agent && t.workload === workload &&
            (view === group || view.repeat === t.repeat));
          assert.equal(rows.length, (workload === 'extraction' ? 16 : 5) * (view === group ? 2 : 1));
          const raw = consumer(rows, false, retry), filtered = consumer(rows, true, retry);
          const { baseline, optimized } = view;
          reconcile(baseline, raw, band === 'full');
          reconcile(optimized, filtered, band === 'full');
          assert.equal(view.lost, raw.filter((t, i) => t.success && !filtered[i].success).length);
          if (!retry) {
            assert.equal(baseline.variableCost, optimized.variableCost);
            assert.equal(view.lost, 0);
          }
          if (workload !== 'extraction') assert.deepEqual(optimized, baseline);
          if (baseline.success && optimized.success) {
            close(view.savings, 1 - optimized.costPerSuccess / baseline.costPerSuccess);
          } else assert.equal(view.savings, null);
          thresholds.push(view.savings !== null && view.savings >= 0.3 && optimized.first >= baseline.first);
        }
        assert.deepEqual(group.byRepeat.map(r => r.meetsTarget), thresholds.slice(1));
        assert.equal(group.meetsTarget, thresholds.every(Boolean));
        assert.equal(group.inconclusive, group.savings === null || group.byRepeat.some(r =>
          r.savings === null || r.meetsTarget !== thresholds[0]));
      }
      for (const view of [groups.extraction, ...groups.extraction.byRepeat]) {
        const retry = view === groups.extraction ? groups.retry : groups.retry.byRepeat[view.repeat - 1];
        for (const arm of ['baseline', 'optimized']) assert.equal(retry[arm].first, view[arm].first);
        eligible &&= view.meetsTarget && !view.lost && !retry.lost;
      }
      eligible &&= groups.extraction.optimized.changed > 0 && !groups.extraction.inconclusive;
    }
    assert.equal(report.enabled[agent], eligible);
  }
});

test('zero successful tasks leave cost per success and savings undefined while retaining charges', () => {
  const copy = structuredClone(data);
  for (const { trials } of copy.blocks) for (const t of trials) {
    if (items.get(t.id).workload === 'classification') t.calls[0].raw = t.calls[0].delivered = false;
  }
  for (const views of Object.values(verify(study, copy).results)) {
    for (const { classification: g } of Object.values(views)) {
      assert.ok(g.inconclusive);
      for (const r of [g, ...g.byRepeat]) {
        assert.ok(!r.meetsTarget && r.baseline.variableCost > 0 && r.optimized.variableCost > 0);
        assert.equal(r.baseline.costPerSuccess, null);
        assert.equal(r.optimized.costPerSuccess, null);
        assert.equal(r.savings, null);
      }
    }
  }
});

test('a stopped retry that would have recovered a wrong value disqualifies the launcher', () => {
  // Make an otherwise qualifying comparison with one baseline success and
  // one recovered first pass in each repeat, independent of measured outcomes.
  const copy = structuredClone(data);
  let wrong, firstRepeat;
  for (const block of copy.blocks.filter(b => b.agent === 'codex')) {
    const rows = block.trials.filter(t => items.get(t.id).workload === 'extraction');
    const target = rows.find(t => wantsObject(items.get(t.id).request));
    assert.ok(target);
    const reference = rows.find(t => t !== target);
    for (const t of rows) {
      const pass = t === reference;
      t.calls = [{ ...t.calls[0], changed: false, object: true, raw: pass, delivered: pass }];
    }
    const retry = { ...target.calls[0], raw: true, delivered: true };
    target.calls = [{ ...target.calls[0], changed: true, object: false, delivered: true }, retry];
    if (block.repeat === 1) firstRepeat = target;
    else {
      wrong = rows.find(t => t !== reference && t !== target && wantsObject(items.get(t.id).request));
      assert.ok(wrong);
      wrong.calls = [{ ...wrong.calls[0], object: false, changed: true }, retry];
    }
  }
  const result = verify(study, copy);
  for (const { extraction, retry } of Object.values(result.results.codex)) {
    assert.ok(extraction.meetsTarget && extraction.byRepeat.every(r => r.meetsTarget));
    assert.equal(extraction.lost, 0);
    assert.equal(retry.lost, 1);
    assert.equal(retry.optimized.stillWrong, 1);
    assert.equal(retry.baseline.calls - retry.optimized.calls, 3);
  }
  assert.equal(result.enabled.codex, false);
  wrong.calls[0].delivered = true;
  assert.equal(verify(study, copy).enabled.codex, true);
  for (const key of ['controls', 'other']) {
    const selection = { ...study.selection, [key]: 1 };
    assert.equal(verify({ ...study, selection }, copy).enabled.codex, false);
  }
  firstRepeat.calls = [{ ...firstRepeat.calls[0], object: true, changed: false, delivered: false }];
  const inconsistent = verify(study, copy);
  const { extraction } = inconsistent.results.codex.observed;
  assert.ok(extraction.savings >= 0.3 && extraction.inconclusive && !extraction.meetsTarget);
  assert.deepEqual(extraction.byRepeat.map(r => r.meetsTarget), [false, true]);
  assert.equal(inconsistent.enabled.codex, false);
});

test('invalid charges, missing replies, invented retries and unapproved fields fail verification', () => {
  for (const alter of [
    b => { b.trials.pop(); },
    b => { b.trials[0].calls = []; },
    b => { b.trials[0].calls[0].output = -1; },
    b => { b.trials[0].calls[0].cacheRead = 1; },
    b => { b.trials[0].calls[0].answer = 'unapproved'; },
    b => {
      const call = { ...b.trials[0].calls[0], object: true, changed: false, raw: false, delivered: false };
      b.trials[0].calls = [call, call];
    },
    b => { b.trials[0].calls[0].object = false; b.trials[0].calls.length = 1; },
    b => { b.trials[1].calls[0].changed = true; },
    b => { b.trials[1].calls[0].delivered = !b.trials[1].calls[0].raw; },
  ]) {
    const copy = structuredClone(data);
    alter(copy.blocks[0]);
    assert.throws(() => verify(study, copy));
  }
});

test('public verification and the generated browser results agree with the installed comparison', async () => {
  assert.deepEqual(await published(), report);
  const browser = await readText(new URL('../docs/accept/installed-data.js', import.meta.url));
  assert.equal(browser, await installedScript());
});
