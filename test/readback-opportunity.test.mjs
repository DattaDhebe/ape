import assert from 'node:assert/strict';
import test from 'node:test';
import { firstCue, opportunity, published } from '../eval/agent/readback/opportunity.mjs';
import { protocol, source } from '../eval/agent/readback/run.mjs';

const check = (at, passes, via) => ({ tool: 'check', at, passes, ok: passes === 8, via });
const save = (at, passes) => [{ tool: 'write_file', ok: true, at }, check(at, passes, 'save')];

test('early timing uses the immediately preceding execution, including manual checks', () => {
  const read = check(1, 7, 'read');
  const failed = save(3, 7);
  assert.equal(firstCue([read, ...failed], 'early'), failed[1]);
  assert.equal(firstCue([check(2, 7), ...failed], 'early'), failed[1]);
  assert.equal(firstCue([read, ...save(2, 6), ...failed], 'early').at, 2);
  assert.equal(firstCue([check(1, 6), ...failed], 'early'), null); // improved
  assert.equal(firstCue([...save(1, 8), ...failed], 'early'), null); // previous pass
  assert.equal(firstCue([...save(1, 6), check(2, 7), ...failed], 'early'), failed[1]);
  assert.equal(firstCue([...save(1, 7), check(2, 6), ...failed], 'early'), null);
  assert.equal(firstCue([read, { tool: 'check', ok: false }, ...failed], 'early'), failed[1]);
  assert.equal(firstCue([read, ...save(2, 8)], 'early'), null);
  assert.equal(firstCue(failed, 'early'), null);
});

test('delayed timing counts only consecutive failing saves, even if the counts improve', () => {
  const start = [check(1, 7, 'read'), check(2, 7), ...save(3, 6), check(4, 6)];
  assert.equal(firstCue(start, 'delayed'), null);
  assert.equal(firstCue([...start, ...save(5, 7)], 'delayed').at, 5);
  assert.equal(firstCue([...start, ...save(5, 8), ...save(6, 7)], 'delayed'), null);
  assert.throws(() => firstCue([], 'unknown'), /timing/);
});

test('unchecked changes break comparisons, rejected edits do not', () => {
  for (const timing of ['early', 'delayed']) {
    const prefix = save(1, 7);
    const write = { tool: 'write_file', ok: true, at: 2 };
    assert.equal(firstCue([...prefix, write, ...save(3, 7)], timing), null);
    write.ok = false;
    assert.equal(firstCue([...prefix, write, ...save(3, 7)], timing).at, 3);
  }
});

test('both hypothetical cues use the first eligible execution without receipt or future knowledge', () => {
  const trace = [check(1, 7), ...save(2, 7), ...save(3, 7), ...save(4, 7), ...save(5, 8)];
  for (const [timing, index] of [['early', 2], ['delayed', 4]]) {
    const hit = trace[index];
    Object.defineProperty(hit, 'received', { get() { assert.fail('Receipt is only known later.'); } });
    assert.equal(firstCue(trace, timing), hit);
    assert.equal(firstCue(trace.slice(0, index), timing), null);
    assert.equal(firstCue(trace.slice(0, index + 1), timing), hit);
  }
});

const ledger = JSON.parse(await source('evidence.json'));
// Independently identified edit proposal turns in the published evidence.
// Each pair is [early, delayed]. A final-turn trigger has no later calls.
const turns = {
  codex: {
    1: { 2: [3], 4: [3, 4] },
    2: { 2: [3, 6], 4: [3, 4], 5: [3, 7] },
  },
  claude: {
    1: { 2: [3, 4], 3: [6, 8], 5: [3, 8] },
    2: { 2: [3, 4], 3: [5, 7], 4: [5, 8], 5: [3, 8] },
  },
};

test('automatic repairs reconcile by repeat and pooled, counting all calls in the denominator', async () => {
  const rows = await published();
  assert.equal(rows.length, 12);
  for (const agent of ['codex', 'claude']) for (const repeat of [1, 2, 'both']) {
    const blocks = ledger.blocks.filter(b => b.arm === 'optimized' && b.agent === agent &&
      (repeat === 'both' || b.repeat === repeat));
    for (const [i, timing] of ['early', 'delayed'].entries()) {
      const row = rows.find(r => r.agent === agent && r.repeat === repeat && r.timing === timing);
      const all = [], later = [];
      let activations = 0, uncredited = 0, checks = 0;
      for (const block of blocks) for (const t of block.trials.filter(t => t.id.startsWith('suite-code-'))) {
        all.push(...t.calls);
        const turn = turns[agent][block.repeat][Number(t.id.slice(-2))]?.[i];
        if (!turn) continue;
        activations++;
        const cue = t.tools.find(a => a.via === 'save' && a.at === turn);
        assert.equal(cue.ok, false);
        if (!cue.received) uncredited++;
        checks += t.tools.filter(a => a.tool === 'check' && a.at > turn && Number.isInteger(a.passes)).length;
        later.push(...t.calls.filter((_, index) => index + 1 > turn));
      }
      assert.deepEqual([row.attempts, row.activations, row.passed, row.executable, row.uncredited, row.laterCalls, row.calls],
        [6 * blocks.length, activations, 0, 0, uncredited, later.length, all.length]);
      assert.equal(row.checks, checks);
      const expected = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, extraCost: 0 };
      for (const call of later) for (const key of Object.keys(call)) expected[key] += call[key];
      assert.deepEqual(row.laterUsage, expected);
      for (const key of ['discounted', 'full']) {
        const cost = calls => calls.reduce((n, c) => n + c.input + 4 * c.output +
          (key === 'full' ? c.cacheRead + c.cacheWrite : c.cacheRead / 10 + 1.25 * c.cacheWrite), 0) / 1e6;
        const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-12);
        close(row[key].spend, cost(all));
        close(row[key].laterSpend, cost(later));
        close(row[key].share, cost(later) / cost(all));
      }
    }
  }
});

test('a synthetic recovery counts as affected, even when both edits share one proposal', async () => {
  const study = await protocol();
  const data = structuredClone(ledger);
  const select = rows => rows.find(r => r.agent === 'codex' && r.repeat === 1 && r.timing === 'early');
  const before = select(opportunity(study, data));
  const block = data.blocks.find(b => b.agent === 'codex' && b.repeat === 1 && b.arm === 'optimized');
  const { tools } = block.trials.find(t => t.id === 'suite-code-01');
  const saveAt = tools.findIndex(a => a.tool === 'write_file');
  tools.splice(saveAt, 0, { ...tools[saveAt] }, { ...tools[saveAt + 1], ok: false, passes: 7 });
  const after = select(opportunity(study, data));
  assert.equal(after.passed, 1);
  assert.equal(after.executable, 1);
  assert.equal(after.activations, before.activations + 1);
  assert.equal(after.laterCalls, before.laterCalls + 1);
  assert.equal(after.checks, before.checks);
});

test('analysis verifies the original ledger and refuses partial automatic repair bills', async () => {
  const study = await protocol();
  const data = structuredClone(ledger);
  const trials = data.blocks.find(b => b.arm === 'optimized').trials;
  const i = trials.findIndex(t => t.id === 'suite-code-01');
  const { id } = trials[i];
  trials[i].tools[0].at = -1;
  assert.throws(() => opportunity(study, data), /Invalid execution turn/);
  trials[i] = { id, calls: [], status: 'unmetered', problem: 'no-final' };
  assert.throws(() => opportunity(study, data), /complete automatic repair/);
});
