import test from 'node:test';
import assert from 'node:assert/strict';
import { artifacts } from '../eval/agent/clubs/report.mjs';
import { readText } from '../eval/run.mjs';
import data from '../docs/scope/clubs-data.mjs';
import { compare, summarize } from '../docs/scope/paired-score.mjs';
import { cacheAudit } from '../docs/scope/paired-cache.mjs';

const source = file => readText(new URL('../eval/agent/clubs/' + file, import.meta.url));
const evidence = JSON.parse(await source('evidence.json'));
const { rows, ballots } = evidence;
const { order } = data;
const aggregate = summarize(rows, order);
const pairs = compare(rows, order);

test('the published club study regenerates from the complete grid and anonymous votes', async () => {
  const files = await artifacts(evidence);
  assert.equal(files.size, 4);
  for (const [name, text] of files) assert.equal(await source(name), text, name);
  assert.deepEqual(data.rows, rows);
  assert.deepEqual(order, JSON.parse(await source('plan.json')).order);
  assert.equal(rows.length, 168);
  assert.equal(rows.flatMap(r => r.calls).length, 254);
  assert.ok(rows.every(r => r.matched));
  assert.equal(rows.filter(r => r.active).length, 24);
  assert.equal(Object.keys(ballots[0]).length, 7);
  assert.deepEqual(ballots[0], ballots[1]);
  assert.deepEqual(ballots[0], ballots[2]);
});

test('all recorded charges, including failed attempts, survive export at both prices', () => {
  // Integer tenths of a microdollar. Claude Code figures are measured subtotals only.
  const targets = [
    ['codex', 'baseline', [0,8,0,3], 521209, 1819654, 5421760, 1537762],
    ['codex', 'optimized', [0,8,0,3], 531511, 1960924, 5549170, 1637170],
    ['claude', 'baseline', [1,14,0,4], 352560, 2621361, 3752220, 1553625],
    ['claude', 'optimized', [1,16,0,4], 322047, 2315661, 3446520, 1348643],
  ];
  for (const [agent, arm, passes, total, discount, full, failed] of targets) {
    const block = rows.filter(r => r.agent === agent && r.arm === arm);
    assert.equal(block.length, 42);
    assert.deepEqual(['code','extraction','classification','writing'].map(w =>
      block.filter(r => r.workload === w && r.passed).length), passes);
    let tokens = 0, spend = 0, fullSpend = 0, failures = 0;
    for (const r of block) for (const c of r.calls) {
      tokens += c.input + c.cacheWrite + c.cacheRead + c.output;
      const base = 10 * c.input + 12.5 * c.cacheWrite + 40 * c.output + 1e7 * c.extraCost;
      spend += base + c.cacheRead;
      fullSpend += base + c.cacheRead * 10;
      if (!r.passed) failures += base + c.cacheRead;
    }
    assert.deepEqual([tokens, spend, fullSpend, failures], [total, discount, full, failed]);
    const result = aggregate.find(t => t.agent === agent && t.arm === arm && !t.round && t.workload === 'all');
    const charges = [result.tokens, result.spend, result.fullSpend];
    assert.deepEqual(charges, agent === 'claude' ? [null, null, null] : [tokens, spend / 1e7, fullSpend / 1e7]);
  }
});

test('matched interruptions leave Claude Code overall and repair costs unknown', () => {
  const missing = rows.filter(r => r.status === 'unmetered');
  assert.equal(missing.length, 4);
  assert.ok(missing.every(r => r.agent === 'claude' && r.id === 'code-es' && !r.passed &&
    r.failure === 'tool-json' && r.calls.length === 2));
  const gaps = pairs.filter(r => r.agent === 'claude' && ['code','all'].includes(r.workload));
  assert.equal(gaps.length, 6);
  assert.ok(gaps.every(r => r.saved === null && r.fullSaved === null && r.decision === 'inconclusive'));
  assert.ok(aggregate.filter(r => r.workload === 'classification').every(r => !r.passed && r.unit === null));
});

test('only Claude Code extraction meets both price thresholds and gains one question twice', () => {
  const positive = pairs.filter(r => ['target','stretch'].includes(r.decision));
  assert.deepEqual(positive.map(r => [r.agent, r.workload, r.round, r.gained]),
    [1,2,0].map(round => ['claude','extraction',round,round ? 1 : 2]));
  assert.ok(pairs.every(r => !r.lost));
  for (const r of rows.filter(r => r.arm === 'baseline')) {
    const match = rows.find(t => t.arm === 'optimized' && t.agent === r.agent && t.id === r.id && t.round === r.round);
    assert.equal(r.passed !== match.passed, r.agent === 'claude' && r.id === 'extraction-fr-4');
    assert.equal(match.calls.length - r.calls.length, r.agent === 'codex' && r.id === 'extraction-es-4' ? r.round * 2 : 0);
  }
  const pct = n => (100 * n).toFixed(2);
  const lookups = pairs.filter(r => r.workload === 'extraction' && !r.round);
  assert.deepEqual(lookups.map(r => [r.agent, pct(r.saved), pct(r.fullSaved)]),
    [['codex','-0.52','-6.56'], ['claude','33.99','33.92']]);
});

test('9 following full guides shifted 19,240 Codex tokens from cache to fresh input', () => {
  const audit = cacheAudit(rows, order);
  const codex = audit.filter(t => t.agent === 'codex' && t.group === 'after');
  assert.deepEqual(codex.map(r => [r.attempts, r.excluded, r.optimizedFresh - r.originalFresh,
    r.originalRead - r.optimizedRead]), [[4,0,6414,6414], [5,0,12826,12826], [9,0,19240,19240]]);
  const claude = audit.filter(t => t.agent === 'claude' && !t.round);
  assert.ok(claude.every(r => r.attempts === 0));
  assert.equal(claude.reduce((n, r) => n + r.excluded, 0), 42);
});

test('the club explorer offers both clients, six measures and four cache groups without a network request', async () => {
  const html = await source('../../../docs/scope/clubs.html');
  assert.match(html, /data-study="clubs"/);
  assert.ok(html.includes("connect-src 'none'"));
  assert.ok(html.includes('href="clubs.csv" download'));
  assert.ok(!html.includes('id="pair"'));
  assert.deepEqual([...html.matchAll(/data-key="(\w+)"/g)].map(m => m[1]),
    ['unit', 'passed', 'tokens', 'spend', 'nCalls', 'nTools']);
  assert.deepEqual([...html.matchAll(/data-group="(\w+)"/g)].map(m => m[1]), ['short','after','stable','cold']);
  for (const name of ['clubs', 'cache-view']) {
    const js = await source('../../../docs/scope/' + name + '.mjs');
    for (const [, id] of js.matchAll(/el\('([^']+)'\)/g)) assert.ok(html.includes('id="' + id + '"'), id);
    assert.doesNotMatch(js, /fetch\(|innerHTML|XMLHttpRequest|localStorage/);
  }
});
