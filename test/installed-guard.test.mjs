import assert from 'node:assert/strict';
import test from 'node:test';
import { codingRequest } from '../profiles/coding-delivery.mjs';
import { wantsObject } from '../profiles/installed-json.mjs';
import { protocol, source } from '../eval/agent/installed/protocol.mjs';
import { audit, safeguarded } from '../eval/agent/installed/safeguard.mjs';
import { verify } from '../eval/agent/installed/verify.mjs';

const study = await protocol();

test('the separate coding check can only decline existing requests and excludes software output', async () => {
  const check = await audit(study);
  assert.equal(check.planSha256, 'b283d5accf177f5518d27b9638215bb4c654b068440117efcd9b9844a4d0a0d9');
  assert.equal(check.originalErrors, 3);
  assert.equal(check.guardedErrors, 0);
  assert.deepEqual(study.selection, { eligible: 8, other: 0, controls: 0 });
  assert.equal(check.declined.length, 5);
  for (const item of study.items) {
    assert.equal(codingRequest(item.request), wantsObject(item.request) && !check.declined.includes(item.id));
  }
  for (const name of ['controls.json', 'code-controls.json']) {
    for (const request of JSON.parse(await source(name))) assert.ok(!codingRequest(request));
  }
});

test('a veto restores every original result and retry charge at both prices without mutating the experiment', async () => {
  const data = JSON.parse(await source('results.json'));
  const before = structuredClone(data);
  const original = verify(study, data);
  const release = await safeguarded(study, data);
  assert.deepEqual(data, before);
  assert.equal(release.selection.eligible, 3);
  for (const [agent, views] of Object.entries(release.results)) {
    const rows = data.blocks.filter(b => b.agent === agent).flatMap(b =>
      b.trials.map(row => ({ ...row, repeat: b.repeat }))).filter(t => t.id.startsWith('installed-extraction-'));
    for (const [price, workloads] of Object.entries(views)) {
      for (const name of ['code', 'classification', 'writing']) {
        assert.deepEqual(workloads[name], original.results[agent][price][name]);
      }
      for (const mode of ['extraction', 'retry']) {
        const g = workloads[mode];
        assert.deepEqual(g.baseline, original.results[agent][price][mode].baseline);
        for (const r of [g, ...g.byRepeat]) {
          const calls = [];
          let first = 0, success = 0;
          for (const { repeat, id, calls: [a, b] } of rows) {
            if (r.repeat && repeat !== r.repeat) continue;
            const active = codingRequest(study.items.find(item => item.id === id).request);
            const key = active ? 'delivered' : 'raw';
            calls.push(a);
            first += Number(a[key]);
            if (mode === 'retry' && b && !(active && a.changed)) {
              calls.push(b);
              success += Number(b[key]);
            } else success += Number(a[key]);
          }
          assert.equal(r.optimized.calls, calls.length);
          assert.equal(r.optimized.first, first);
          assert.equal(r.optimized.success, success);
          for (const key of ['input', 'output', 'cacheRead', 'cacheWrite', 'extraCost']) {
            assert.equal(r.optimized[key], calls.reduce((n, c) => n + c[key], 0));
          }
        }
      }
    }
    assert.equal(release.enabled[agent], original.enabled[agent] && Object.values(views).every(view =>
      view.extraction.meetsTarget && !view.extraction.inconclusive && view.extraction.optimized.changed > 0 &&
      !view.extraction.lost && !view.retry.lost && view.extraction.byRepeat.every(r => r.meetsTarget)));
  }
});
