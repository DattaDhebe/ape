import test from 'node:test';
import assert from 'node:assert/strict';
import { protocol, source } from '../eval/agent/changes/run.mjs';
import { verify } from '../eval/agent/changes/report.mjs';
import { changesScript } from '../scripts/export-changes.mjs';

const study = await protocol();
const data = JSON.parse(await source('evidence.json'));
const { results } = verify(study, data);
const view = file => source('../../../docs/reporter/' + file);

test('the case comparison matches the frozen inventory and anonymous evidence', async () => {
  assert.equal(study.planSha256, '446c8a43b806a12063fa8dbced1e4f7059c01ae6e13d38b739f3d3da64469e8a');
  assert.equal(data.blocks.length, 8);
  const rows = data.blocks.flatMap(b => b.trials);
  assert.equal(rows.length, 144);
  assert.equal(study.items.filter(t => t.source).length, 6);
  assert.equal(study.items.filter(t => t.inline).length, 6);
  for (const [i, b] of data.blocks.entries()) {
    assert.equal(b.planSha256, study.planSha256);
    assert.deepEqual(b.trials.map(t => t.id), study.blocks[i].schedule.map(t => t.id));
    for (const t of b.trials) {
      if (t.status === 'unmetered') continue;
      if (t.consulted) assert.ok(study.items.find(item => item.id === t.id).source);
      const tags = t.tools.filter(a => a.via).map(a => a.via);
      assert.ok(tags.length <= 2 && new Set(tags).size === tags.length);
      if (b.arm === 'baseline' || !t.id.startsWith('suite-code')) assert.deepEqual(tags, []);
    }
  }
  assert.doesNotMatch(JSON.stringify(data), /"(?:answer|request|rubric|prompt|path|content|text|messages|tool_call_id)":/);
  for (const panel of data.reviews) {
    assert.equal(panel.length, 3);
    for (const vote of panel) assert.match(vote, /^[01]{4}$/);
  }
  assert.equal(await view('changes-data.js'), await changesScript());
  assert.match(await view('changes.html'), /src="changes-data\.js"[\s\S]*src="two-checks\.js"/);
  assert.match(await view('index.html'), /href="changes\.html"/);
});

test('case comparison charges every attempt and prices test feedback once', () => {
  for (const [price, band] of Object.entries(results)) {
    const rates = { ...study.plan.rates };
    if (price === 'cold') rates.cacheRead = rates.cacheWrite = rates.input;
    for (const [agent, groups] of Object.entries(band)) {
      for (const [name, group] of Object.entries(groups)) {
        for (const row of [group, ...group.byRepeat]) {
          for (const arm of ['baseline', 'optimized']) {
            const trials = data.blocks.filter(b => b.arm === arm && b.agent === agent &&
              (row === group || row.repeat === b.repeat)).flatMap(b => b.trials)
              .filter(t => t.id.startsWith('suite-' + name + '-'));
            const side = row[arm];
            const usage = trials.flatMap(t => t.calls);
            const passed = trials.filter(t => t.pass).length;
            const unknown = trials.filter(t => t.status === 'unmetered').length;
            const spend = usage.reduce((n, c) => n + c.extraCost +
              Object.entries(rates).reduce((sum, [k, rate]) => sum + c[k] * rate, 0) / 1e6, 0);
            const tools = trials.flatMap(t => t.tools ?? []);
            assert.equal(side.bytes, tools.reduce((sum, action) => sum + action.bytes, 0));
            if (name === 'code') {
              const saves = tools.filter(t => t.via === 'save' && !t.ok);
              assert.equal(side.failedSave, saves.length);
              assert.ok(side.failedSave >= side.notes && side.notes >= side.noticed);
              assert.ok(side.changed >= side.sameTotal && side.changed <= side.failedSave);
              if (arm === 'baseline') assert.equal(side.extraBytes, 0);
              if (arm === 'optimized' && !side.noticed) assert.ok(row.inconclusive);
            }
            assert.equal(side.setup, 0);
            assert.equal(side.calls, usage.length);
            assert.equal(side.unknownCalls, unknown);
            assert.equal(side.attempts, trials.length);
            assert.equal(side.first, passed);
            assert.equal(side.success, passed);
            assert.equal(side.first, side.strict + side.needsAutomatic);
            assert.ok(Math.abs(spend - side.variableCost) < 1e-10);
            if (!passed || unknown) assert.equal(side.costPerSuccess, null);
            else assert.ok(Math.abs(spend / passed - side.costPerSuccess) < 1e-10);
          }
          if (row.lost || row.inconclusive) assert.equal(row.meetsTarget, false);
          const a = row.baseline.costPerSuccess, b = row.optimized.costPerSuccess;
          if (!a || b === null) assert.equal(row.savings, null);
          else assert.ok(Math.abs(1 - b / a - row.savings) < 1e-10);
        }
      }
    }
  }
});
test('published changes carry only two public bits from automatic runs and recompute every failure notice', () => {
  const census = { received: 0, changed: 0, incomplete: 0, saves: 0 };
  for (const { trials } of data.blocks) for (const trial of trials) {
    if (trial.status === 'unmetered') {
      census.incomplete++;
      continue;
    }
    for (const tool of trial.tools) {
      if (!tool.via) assert.equal(Object.hasOwn(tool, 'publicPasses'), false);
      else {
        assert.match(tool.publicPasses, /^[01]{2}$/);
        if (tool.via === 'read') assert.equal(tool.publicPasses, '01');
        if (tool.via === 'save') census.saves++;
      }
    }
  }
  for (const { code } of Object.values(results.observed)) {
    census.received += code.optimized.noticed;
    census.changed += code.optimized.changed;
    census.saves -= code.optimized.savedChecks;
  }
  assert.deepEqual(census, { received: 6, changed: 1, incomplete: 1, saves: 0 });
});
