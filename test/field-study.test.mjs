import assert from 'node:assert/strict';
import test from 'node:test';
import { published } from '../eval/agent/fields/evidence.mjs';
import { savings, verify } from '../eval/agent/fields/report.mjs';
import { charges } from '../eval/agent/fields/recovery.mjs';

const { study, data, results, routed } = await published();
const both = (agent, group = 'all') => results.find(t => t.agent === agent && !t.repeat && t.group === group);

test('all 176 attempts include twelve exact direct answers, abstentions and the interrupted repair', () => {
  const rows = data.blocks.flatMap(b => b.rows);
  assert.equal(rows.length, 176);
  assert.equal(rows.filter(r => r.status === 'local').length, 12);
  assert.equal(results.length, 30);
  for (const r of results) {
    assert.equal(r.baseline.local, 0);
    const exposed = ['all', 'extraction'].includes(r.group);
    assert.equal(r.optimized.local, exposed ? (r.repeat ? 3 : 6) : 0);
    if (!exposed || r.agent === 'claude') assert.ok(!r.threshold && !r.stretch);
    if (!r.repeat) {
      for (const arm of ['baseline', 'optimized']) {
        for (const k of ['calls','attempts','local','passes','working','unknown','input','output','cacheRead','cacheWrite']) {
          const repeats = results.filter(t => t.agent === r.agent && t.group === r.group && t.repeat);
          assert.equal(r[arm][k], repeats.reduce((n,t) => n + t[arm][k], 0));
        }
      }
    }
  }
  for (const agent of ['codex','claude']) {
    assert.equal(both(agent).baseline.attempts, 44);
    assert.equal(both(agent, 'extraction').optimized.attempts, 20);
    const billed = data.blocks.filter(b => b.agent === agent).flatMap(b => b.rows.flatMap(t => t.charges));
    const r = both(agent);
    assert.equal(billed.length, r.baseline.calls + r.optimized.calls);
    for (const [j, field] of ['input', 'cacheRead', 'cacheWrite', 'output'].entries()) {
      assert.equal(billed.reduce((n,t) => n + t[j], 0), r.baseline[field] + r.optimized[field]);
    }
  }
});

test('an interrupted attempt keeps all known usage and cannot qualify or be silently priced', () => {
  assert.deepEqual(data.blocks[4].rows[13], { id: 'fields-code-02', status: 'interrupted', charges });
  const r = both('claude');
  assert.equal(r.baseline.unknown, 1);
  assert.equal(r.baseline.cost, null);
  assert.equal(r.baseline.full, null);
  assert.equal(savings(r, 'cost'), null);
  assert.equal(savings(both('claude', 'code'), 'full'), null);
  assert.ok(both('claude','extraction').baseline.cost > 0);
});

test('no changing the local decision, dropping charges or leaking replies into public evidence', () => {
  const check = mutate => {
    const draft = structuredClone(data);
    mutate(draft.blocks);
    assert.throws(() => verify(study, draft, routed));
  };
  const hit = blocks => blocks.flatMap(b => b.rows).find(r => r.status === 'local');
  check(b => { hit(b).answer = 'never publish'; });
  check(b => { hit(b).charges.push([1,0,0,1]); });
  check(b => { hit(b).status = 'exit'; });
  check(b => { b[4].rows[13].charges.pop(); });
  check(b => { b[4].rows[13].charges[0][1]++; });
  check(b => { b[4].rows[13].status = 'complete'; });
  check(b => { b[0].rows[0] = { id: b[0].rows[0].id, status: 'local', charges: [] }; });
  check(b => { b[1].rows.pop(); });
  const wrong = new Map(routed);
  const [id, direct] = [...wrong][0];
  wrong.set(id, { ...direct, text: '{}' });
  assert.throws(() => verify(study, data, wrong));
});

test('zero passes, missing usage and a zero-cost successful delivery have distinct meanings', () => {
  const a = { passes: 2, cost: 2 };
  const calculate = optimized => savings({ baseline: a, optimized }, 'cost');
  assert.equal(calculate({ cost: 0, passes: 1 }), 1);
  assert.equal(calculate({ cost: null, passes: 1 }), null);
  assert.equal(calculate({ cost: 1, passes: 0 }), null);
  assert.equal(calculate({ cost: 3, passes: 2 }), -0.5);
});
