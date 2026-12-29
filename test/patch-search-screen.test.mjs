import assert from 'node:assert/strict';
import test from 'node:test';
import { protocol } from '../eval/agent/patch-search/run.mjs';
import { ready, source, study, totals } from '../eval/agent/patch-search/screen.mjs';

test('the frozen search results cover every task once in the original order', async () => {
  const tasks = await study();
  for (const [group, expected, probes] of [
    ['fresh', [[1,0,17],[5,0,13],[5,0,13]], 101],
    ['history', [[1,0,41],[7,1,34],[10,0,32]], 210],
  ]) {
    const rows = JSON.parse(await source(group + '-screen.json'));
    assert.deepEqual(rows.map(x => [x.id,x.language]), tasks[group].map(x => [x.id,x.language]));
    assert.equal(rows.reduce((n,r) => n+r.probes, 0), probes);
    for (const row of rows) {
      assert.equal(row.both !== null, row.reason === 'review');
      assert.ok(row.candidates <= 24 && row.probes <= row.candidates + 3);
    }
    for (const [i,key] of ['scanner','focused','both'].entries()) {
      assert.ok(rows.every(row => [true,false,null].includes(row[key])));
      const [correct,wrong,declined] = expected[i];
      assert.deepEqual(totals(rows,key), { correct,wrong,declined });
    }
    assert.equal(ready(rows), group === 'fresh');
  }
});

test('a wrong hint, too few correct hints or a partial study cannot qualify', () => {
  const rows = Array.from({ length:18 }, (_,i) => ({ both:i < 3 ? true : null }));
  assert.ok(ready(rows));
  assert.equal(ready(rows.slice(0,-1)), false);
  rows[17].both = false;
  assert.equal(ready(rows), false);
  rows[17].both = rows[2].both = null;
  assert.equal(ready(rows), false);
});

test('the unchanged pilot uses all projects, reverses order and compares both setups per client', async () => {
  const { planSha256, blocks, items } = await protocol();
  assert.equal(planSha256, 'e348bcc92a4a99c40baa34ed8bfdad645c4c6e93e7959b9dc2bc14fb4d20b36b');
  assert.equal(blocks.length, 8);
  const seen = new Set();
  for (const { repeat, agent, arm, schedule } of blocks) {
    const order = repeat === 1 ? items : items.toReversed();
    assert.deepEqual(schedule.map(t => t.id), order.map(t => t.id));
    for (const { id } of schedule) seen.add([repeat, agent, arm, id].join('/'));
  }
  assert.equal(seen.size, 144);
  for (const agent of ['codex','claude']) {
    const order = n => blocks.filter(b => b.agent === agent && b.repeat === n).map(b => b.arm);
    assert.deepEqual(order(1).toSorted(), ['baseline','optimized']);
    assert.deepEqual(order(2), order(1).toReversed());
  }
});
