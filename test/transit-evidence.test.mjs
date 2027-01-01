import test from 'node:test';
import assert from 'node:assert/strict';
import { artifacts } from '../eval/agent/transit/report.mjs';
import { readText } from '../eval/run.mjs';
import data from '../docs/scope/transit-data.mjs';
import { compare } from '../docs/row-hook/library-score.mjs';
import { cacheAudit } from '../docs/scope/transit-cache.mjs';

const source = file => readText(new URL('../eval/agent/transit/' + file, import.meta.url));
const evidence = JSON.parse(await source('evidence.json'));
const { rows, ballots } = evidence;
const selected = data.routes.filter(r => r.short).map(r => r.id);

test('all transport results regenerate from public usage and anonymous grades', async () => {
  const files = await artifacts(evidence);
  assert.equal(files.size, 4);
  for (const [name, text] of files) assert.equal(await source(name), text, name);
  assert.deepEqual(data.rows, rows);
  assert.equal(rows.length, 144);
  assert.equal(rows.flatMap(r => r.calls).length, 301);
  assert.ok(rows.every(r => r.matched && r.failure === null));
  assert.equal(rows.filter(r => r.arm === 'optimized' && selected.includes(r.id)).length, 16);
  const criteria = Object.keys(ballots[0]).flatMap(id => [0,1,2,3].map(i => new Set(ballots.map(b => b[id][i])).size));
  assert.equal(criteria.length, 76);
  assert.equal(criteria.filter(n => n === 1).length, 75);
});

test('independent per-workload passes and token sums include all the failed calls', () => {
  const targets = [
    ['codex', 'baseline', [2,2,0,2], 433263, 1405974, 4543950],
    ['codex', 'scoped', [0,4,0,1], 495091, 1559788, 5203600],
    ['codex', 'optimized', [0,6,2,0], 348449, 1179284, 3661340],
    ['claude', 'baseline', [2,4,0,0], 280675, 1736272, 3058390],
    ['claude', 'scoped', [1,4,0,2], 284031, 1764111, 3095670],
    ['claude', 'optimized', [1,4,2,0], 282113, 1587401, 3073670],
  ];
  for (const [agent, arm, correct, total, discount, full] of targets) {
    const block = rows.filter(r => r.agent === agent && r.arm === arm);
    assert.equal(block.length, 24);
    assert.deepEqual(['code','extraction','classification','writing'].map(w =>
      block.filter(r => r.workload === w && r.passed).length), correct);
    let tokens = 0, spend = 0, fullSpend = 0;
    for (const c of block.flatMap(r => r.calls)) {
      tokens += c.input + c.cacheWrite + c.cacheRead + c.output;
      const base = 10 * c.input + 12.5 * c.cacheWrite + 40 * c.output + 1e7 * c.extraCost;
      spend += base + c.cacheRead;
      fullSpend += base + c.cacheRead * 10;
    }
    assert.deepEqual([tokens, spend, fullSpend], [total, discount, full]);
  }
});

test('extraction passes both rounds and prices, with losses outside extraction in both agents', () => {
  const pairs = compare(rows);
  for (const [agent, gained, lost, usd, allFresh] of [
    ['codex', 6,4,'78.47','73.27'], ['claude', 2,1,'30.99','30.87'],
  ]) {
    const all = pairs.find(r => r.agent === agent && r.workload === 'all' && !r.round);
    assert.deepEqual([all.gained, all.lost, all.decision], [gained, lost, 'inconclusive']);
    const matches = pairs.filter(r => r.agent === agent && r.workload === 'extraction');
    assert.equal(matches.length, 3);
    assert.ok(matches.every(r => !r.lost && r.saved >= .30 && r.fullSaved >= .30));
    const pooled = matches.find(r => !r.round);
    assert.deepEqual([pooled.saved,pooled.fullSaved].map(v => (v*100).toFixed(2)), [usd,allFresh]);
    assert.ok(!pairs.some(r => r.agent === agent && !r.round && r.workload !== 'extraction' &&
      ['stretch','target'].includes(r.decision)));
  }
});

test('reverse-order Codex openings after short requests shift 6,448 tokens from reads to fresh input', () => {
  for (const r of cacheAudit(rows, selected).filter(r => r.group === 'after' && r.round)) {
    const delta = r.agent === 'codex' && r.round === 2 ? 6448 : 0;
    assert.equal(r.excluded, 0);
    assert.equal(r.attempts, 4);
    assert.equal(r.selectedFresh - r.ruleFresh, delta);
    assert.equal(r.ruleRead - r.selectedRead, delta);
  }
});
