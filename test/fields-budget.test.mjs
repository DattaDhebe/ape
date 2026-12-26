import assert from 'node:assert/strict';
import test from 'node:test';
import { results } from '../docs/fields/integrated.mjs';
import { forecast, groups, plan, required } from '../docs/fields/budget.mjs';

test('a spend cut is local to affected tasks and the threshold includes an exact tie', () => {
  const input = { tasks: 10, passes: 7, spend: 100, selected: 5, solved: 2, affected: 60 };
  assert.equal(required(null, 25, 30), null);
  assert.equal(required(input, 50, 30).needed, 0);
  assert.equal(required(input, 49, 30).needed, 1);
  assert.equal(required(input, 0, 30).needed, 3);
  assert.equal(required(input, 0, 50).possible, false);
  assert.equal(required(input, 0, 30).available, 3);
  assert.equal(required(input, 0, 30).ceiling, 0.72);
  for (const bad of [{ passes: 0 }, { passes: 9 }, { selected: 1 }, { solved: -1 },
    { spend: null }, { affected: 101 }, { selected: 10 }, { tasks: 1.1 }, { affected: 0.25 }]) {
    assert.equal(required({ ...input, ...bad }, 10, 30), null);
  }
  assert.equal(required(input, 101, 30), null);
  assert.equal(required(input, 100, 100), null);
});

test('published ceilings use complete original sessions only, ignoring every optimized outcome', () => {
  const stock = results.map(({ optimized, ...r }) => r);
  for (const agent of ['codex', 'claude']) {
    const row = plan(stock, agent, 'code', 25, 30);
    assert.equal(row.minimum, 4);
    assert.equal(row.available, 7);
    assert.ok(row.possible);
    assert.deepEqual(row.requiredIn, [2, 2]);
    assert.equal(row.share.toFixed(3), agent === 'codex' ? '0.609' : '0.506');
  }
  const prose = plan(stock, 'codex', 'writing', 100, 30);
  assert.ok(!prose.possible);
  assert.equal(prose.best.toFixed(3), '0.232');
  const estimate = source => plan(source, 'claude', 'code', 25, 30);
  for (const mutate of [
    r => { r.baseline.unknown = 1; }, r => { r.baseline.passes++; },
    r => { r.baseline.cacheRead++; }, r => { r.baseline.cost = null; },
    r => { r.baseline.output = -1; },
  ]) {
    const changed = structuredClone(stock);
    mutate(changed.find(r => r.agent === 'claude' && !r.repeat && r.group === 'all'));
    assert.equal(estimate(changed), null);
  }
  assert.equal(estimate([]), null);
  assert.equal(estimate([...stock, ...stock]), null);
  assert.equal(forecast(stock, 'codex', 'other', 'full', 25, 30), null);
});

// Independent brute force across both rounds using published dollar amounts,
// without relying on the calculator's integer pricing or rounding formula.
test('all scenarios require enough gains for each round, pooled, at both prices', () => {
  for (const agent of ['codex', 'claude']) for (const group of Object.keys(groups)) {
    const metrics = (repeat, name) => results.find(row =>
      row.agent === agent && row.group === name && row.repeat === repeat).baseline;
    const failures = r => metrics(r, group).attempts - metrics(r, group).passes;
    for (const target of [30, 50]) for (const cut of [0, 25, 50, 75, 100]) {
      const row = plan(results, agent, group, cut, target);
      function clears(repeat, gain) {
        const whole = metrics(repeat, 'all');
        return ['cost', 'full'].every(k => {
          const bill = whole[k] - metrics(repeat, group)[k] * cut / 100;
          const allowed = whole[k] / whole.passes * (100 - target) / 100;
          return bill / (whole.passes + gain) <= allowed + 1e-12;
        });
      }
      const possible = [];
      for (let a = 0; a <= failures(1); a++) for (let b = 0; b <= failures(2); b++) {
        if (clears(1, a) && clears(2, b) && clears(0, a + b)) possible.push(a + b);
      }
      assert.equal(row.possible, possible.length > 0);
      if (row.possible) assert.equal(row.minimum, Math.min(...possible));
    }
  }
});
