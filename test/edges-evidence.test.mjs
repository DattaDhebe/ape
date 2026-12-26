import assert from 'node:assert/strict';
import test from 'node:test';
import { published } from '../eval/agent/edges/evidence.mjs';
import { screen, history, read } from '../eval/agent/edges/screen.mjs';
import { outcomes } from '../eval/agent/edges/outcomes.mjs';
import { csv, markdown } from '../eval/agent/edges/tables.mjs';
import { verify } from '../eval/agent/edges/report.mjs';
import calculator from '../docs/reporter/edges.js';

const input = await published();
const { study, data, results } = input;
const total = arm => arm.input + arm.cacheRead + arm.cacheWrite + arm.output;

test('the frozen conditions, new repairs and separate archival screen reproduce', async () => {
  assert.equal(study.planSha256, '623eca66670a7dbf9970f4540201f4ef4931b1596381e0fc31cf90131584df13');
  assert.deepEqual(await screen(), { fresh: { tasks: 6, eligible: 2, probes: 5, correct: 2, wrong: 0, declined: 4 }, ready: true });
  const past = await history();
  assert.equal(past.rows.length, 22);
  assert.deepEqual(past.pooled, { tasks: 128, eligible: 16, probes: 39, correct: 0, wrong: 2, declined: 126 });
});

test('both clients retain each task twice with the opposite order in the second round', () => {
  assert.equal(data.blocks.length, 8);
  const ids = b => b.rows.map(r => r.id);
  const first = ids(data.blocks[0]);
  assert.equal(new Set(first).size, 12);
  assert.equal(results.length, 30);
  for (const block of data.blocks) {
    assert.deepEqual(ids(block), block.repeat === 1 ? first : first.slice().reverse());
    const ok = Object.keys(block.rows[0]).every(k => !['request', 'prompt', 'content', 'reply', 'answer', 'path'].includes(k));
    assert.ok(ok);
  }
  for (const agent of ['codex', 'claude']) for (const arm of ['baseline', 'optimized']) {
    const selected = data.blocks.filter(t => t.agent === agent && t.arm === arm);
    assert.deepEqual(selected.map(t => t.repeat), [1, 2]);
    const all = results.find(t => t.agent === agent && !t.repeat && t.group === 'all')[arm];
    const attempts = selected.flatMap(t => t.rows);
    assert.equal(all.attempts, 24);
    const charges = attempts.flatMap(t => t.charges);
    assert.equal(all.calls, charges.length);
    assert.equal(total(all), charges.flat().reduce((n, c) => n + c, 0));
    assert.equal(all.unknown, attempts.filter(t => t.status === 'unmetered').length);
    if (all.unknown) {
      assert.equal(all.cost, null);
      assert.equal(all.full, null);
    } else {
      const discounted = charges.reduce((n, [i, r, w, o]) => n + 20 * i + 2 * r + 25 * w + 80 * o, 0);
      const full = charges.reduce((n, [i, r, w, o]) => n + i + r + w + 4 * o, 0);
      assert.equal(all.cost, discounted / 20e6);
      assert.equal(all.full, full / 1e6);
    }
  }
});

test('the independent eligibility and final working counts reconcile across both clients and rounds', async () => {
  const rows = await outcomes(input);
  assert.equal(rows.length, 24);
  for (const r of rows) {
    assert.equal(r.attempts, (r.eligible ? 2 : 4) * (r.repeat ? 1 : 2));
    assert.ok(r.working >= r.delivered && r.publicPass >= r.delivered);
    assert.ok(r.exposed >= r.exact && r.publicPass >= r.publicOnly);
    if (!r.eligible || r.arm === 'baseline') assert.equal(r.exposed, 0);
  }
  const corrupted = structuredClone(data);
  corrupted.blocks[0].rows[0].edge = [2, 2, true, false];
  assert.throws(() => verify(study, corrupted), assert.AssertionError);
});

test('published totals, costs and downloadable before/after CSV agree on every selection', async () => {
  const report = await read('README.md');
  assert.ok(report.includes(markdown(results)));
  const raw = await read('../../../docs/reporter/edges.csv');
  assert.equal(raw, csv(results));
  const [columns, ...lines] = raw.trimEnd().split('\n').map(line => line.split(','));
  assert.equal(lines.length, 60);
  for (const fields of lines) {
    assert.equal(fields.length, columns.length);
    const row = Object.fromEntries(columns.map((k, i) => [k, fields[i]]));
    const r = results.find(t => t.agent === row.agent && t.group === row.workload &&
      String(t.repeat || 'both') === row.round);
    const key = row.input_price === 'discounted' ? 'cost' : 'full';
    for (const [arm, name] of [[r.baseline, 'before'], [r.optimized, 'after']]) {
      assert.equal(+row['first_passes_' + name], arm.passes);
      assert.equal(+row['eventual_passes_' + name], arm.passes);
      assert.equal(+row['metered_tokens_' + name], total(arm));
      const price = calculator.estimateEdge(arm, key, 0, 0);
      for (const [prefix, n] of [['estimated_spend_usd_', price.spend], ['estimated_usd_per_success_', price.each]]) {
        if (n === null) assert.equal(row[prefix + name], '');
        else assert.equal(+row[prefix + name], +n.toFixed(10));
      }
    }
  }
});
