import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { opening, published } from '../eval/agent/listing/opportunity.mjs';

test('only an isolated first listing then a target read on the next call qualifies', () => {
  const list = { at: 1, tool: 'list_files', ok: true };
  const read = { at: 2, tool: 'read_file', ok: true, target: true };
  const check = { at: 2, tool: 'check', ok: false };
  for (const tools of [[list, read], [list, read, { ...check, via: 'read' }]]) {
    assert.deepEqual(opening(tools), { listed: true, followed: true });
  }
  for (const tools of [[], [list, { ...read, at: 1 }], [list, list, read], [{ ...list, ok: false }, read],
    [{ ...list, at: 2 }, { ...read, at: 3 }]]) {
    assert.deepEqual(opening(tools), { listed: false, followed: false });
  }
  for (const tools of [[list], [list, { ...read, at: 3 }], [list, { ...read, target: false }],
    [list, { ...read, ok: false }], [list, read, check], [list, read, read]]) {
    assert.deepEqual(opening(tools), { listed: true, followed: false });
  }
});

const rows = await published();
const find = (agent, setup = 'all', study = 'all') =>
  rows.find(r => r.agent === agent && r.setup === setup && r.study === study);

test('repair coverage separates missing histories, non-target starts and read-only controls', () => {
  assert.equal(rows.length, 24);
  for (const [agent, totals] of [
    ['codex', [96, 92, 4, 18, 79, 78, 40, 37, 483, 192, 21]],
    ['claude', [96, 95, 1, 6, 83, 78, 32, 35, 580, 192, 3]],
  ]) {
    const r = find(agent);
    assert.deepEqual([r.attempts, r.histories, r.interrupted, r.retainedCalls, r.listed, r.pairs,
      r.named, r.passed, r.calls, r.controls, r.controlsListed], totals);
    const a = find(agent, 'baseline'), b = find(agent, 'installed');
    assert.deepEqual([a.attempts, a.interrupted, a.listed, b.attempts], [36, 0, 33, 60]);
    assert.deepEqual([a.pairs, b.listed, b.pairs], agent === 'codex' ? [33, 46, 45] : [28, 50, 50]);
  }
});

test('disjoint calls reconcile for every client, experiment and setup at both price assumptions', async () => {
  const blocks = [];
  for (const study of ['readback', 'recovery', 'example']) {
    const file = new URL('../eval/agent/' + study + '/evidence.json', import.meta.url);
    for (const b of JSON.parse(await readFile(file, 'utf8')).blocks) blocks.push({ study, ...b });
  }
  const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-12);
  for (const row of rows) {
    const repairs = [], reads = [], controls = [], interrupted = [];
    for (const b of blocks) {
      if (b.agent !== row.agent || row.study !== 'all' && b.study !== row.study ||
          row.setup !== 'all' && (row.setup === 'baseline') !== (b.arm === 'baseline')) continue;
      for (const t of b.trials) {
        if (!t.id.startsWith('suite-code-')) controls.push(...t.calls);
        else if (t.status === 'unmetered') interrupted.push(...t.calls);
        else {
          repairs.push(...t.calls);
          // In these fixed records, each opening call proposed at most one tool.
          const [first, second] = t.tools;
          if (first?.tool === 'list_files' && first.ok && first.at === 1 &&
              second?.tool === 'read_file' && second.target && second.ok && second.at === 2) {
            reads.push(t.calls[1]);
          }
        }
      }
    }
    assert.deepEqual([row.calls, row.pairs, row.retainedCalls], [repairs.length, reads.length, interrupted.length]);
    assert.equal(row.otherStarts + row.withoutRead + row.pairs + row.interrupted, row.attempts);
    for (const [key, value] of Object.entries(row.reads)) {
      assert.equal(value, reads.reduce((n, call) => n + call[key], 0));
    }
    for (const rate of ['discounted', 'full']) {
      const cost = calls => calls.reduce((n, c) => n + c.extraCost + (c.input + 4 * c.output +
        (rate === 'full' ? c.cacheRead + c.cacheWrite : c.cacheRead / 10 + 1.25 * c.cacheWrite)) / 1e6, 0);
      const price = row[rate];
      close(price.readSpend, cost(reads));
      close(price.repairSpend, cost(repairs));
      close(price.controlSpend, cost(controls));
      close(price.retainedSpend, cost(interrupted));
      close(price.share, cost(reads) / cost(repairs));
      close(price.mixShare, cost(reads) / (cost(repairs) + cost(controls)));
    }
  }
});
