import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { blind } from '../eval/agent/report.mjs';
import { record, verify } from '../eval/agent/grounded/report.mjs';

// Exercise grading with old project metadata and synthetic calls only.
const load = async name => JSON.parse(await readFile(new URL('../eval/agent/listing/' + name, import.meta.url)));
const items = [...await load('repairs.json'), ...await load('tasks.json')];
for (const t of items.filter(t => t.file)) t.report = /[14]$/.test(t.id) ? 'focus' : 'green';
const plan = {
  rates: { input: 1, output: 4, cacheRead: 0.1, cacheWrite: 1.25 }, uses: 200, repeats: 2,
  agents: { codex: 'one', claude: 'two' }, runtime: { digest: 'model' },
  toolHashes: { codex: 'tools1', claude: 'tools2' }, workloads: ['code', 'extraction', 'classification', 'writing'],
  context: 24576, limit: 8,
};
const blocks = [];
for (const agent of ['codex', 'claude']) for (const repeat of [1, 2]) {
  const schedule = items.map(({ id, request }) => ({ id, request }));
  if (repeat === 2) schedule.reverse();
  const arms = ['baseline', 'counts', 'optimized'];
  for (const arm of repeat === 1 ? arms : arms.reverse()) blocks.push({ agent, arm, repeat, schedule });
}
const study = { plan, blocks, items, planSha256: 'plan' };
const receipt = at => ({ received: true, receivedAt: at + 1 });
const missing = { received: false, receivedAt: null };
const check = (at, ok, passes) => ({ tool: 'check', at, ok, passes, bytes: 500, ...receipt(at) });
const save = { tool: 'write_file', at: 3, ok: true, bytes: 6 };
const access = (at, tool = 'read_file') => ({ tool, at, ok: true, bytes: 80, source: true, ...receipt(at) });

function trial({ agent, arm }, { id }) {
  const item = items.find(t => t.id === id);
  const calls = length => Array.from({ length }, () => ({
    input: { baseline: 10000, counts: 1000, optimized: 100 }[arm],
    output: 10, cacheRead: 20, cacheWrite: 1, extraCost: 0,
  }));
  const bytes = Buffer.byteLength(Object.keys(item.files).sort().join('\n'));
  const list = { tool: 'list_files', at: 1, ok: true, bytes };
  const row = { id, calls: calls(1), status: 'complete', answer: '', tools: [] };
  if (item.file) {
    if (agent === 'codex' && id.endsWith('01')) {
      row.tools = [list, check(2, false, 7), save, check(4, true, 8)];
      row.calls = calls(5);
      row.answer = item.reference;
    }
    return row;
  }
  row.answer = item.rubric ? 'private writing ' + arm : typeof item.expected === 'string' ?
    item.expected : JSON.stringify(item.expected);
  if (!item.inline) {
    row.tools = id.endsWith('02') ? [access(1)] : id.endsWith('03') ? [list, access(2)] : [access(1, 'search')];
    row.calls = calls(row.tools.length + 1);
  }
  return row;
}

const runs = blocks.map(b => ({ trials: b.schedule.map(t => trial(b, t)) }));
const panel = blind(items, runs).map(r => ({ ...r, votes: ['1111', '1111', '0000'], checks: '1111' }));
const data = await record(study, runs, panel);
const find = (d, task, arm = 'optimized', repeat = 1) => d.blocks.find(b =>
  b.agent === 'codex' && b.arm === arm && b.repeat === repeat).trials.find(t => t.id === 'suite-' + task);
const edit = mutate => {
  const copy = structuredClone(data);
  mutate(copy);
  return verify(study, copy);
};

test('all three pairs use shared blinded grades and qualify without previews at both prices and in both repeats', () => {
  assert.equal(data.reviews.length, panel.length);
  assert.doesNotMatch(JSON.stringify(data), /private writing|public\/|function solve|request|answer|"digest"/i);
  const report = verify(study, data);
  for (const [view, ratio] of [[report, 100], [report.guide, 10], [report.change, 10]]) {
    assert.deepEqual(view.qualifies, { codex: true, claude: false });
    for (const band of Object.values(view.results)) {
      const { extraction, classification, writing, code } = band.codex;
      for (const group of [extraction, classification, writing]) {
        assert.equal(group.baseline.input / group.optimized.input, ratio);
        assert.equal(group.meetsTarget, true);
        assert.equal(group.optimized.first, 8);
        assert.equal(group.optimized.split.selfContained.first, 2);
        assert.equal(group.optimized.split.document.first, 6);
        assert.equal(group.optimized.receivedReads, 6);
        assert.equal(group.optimized.firstReads, 2);
        assert.equal(group.optimized.listed, 2);
        assert.equal(group.optimized.toolCounts.search, 2);
        for (const row of group.byRepeat) {
          assert.equal(row.meetsTarget, true);
          assert.deepEqual(row.optimized.split.document,
            { attempts: 3, first: 3, correct: 3, correctWithoutSource: 0, consulted: 3, firstReads: 1 });
        }
      }
      const r = code.optimized;
      assert.deepEqual([r.checks, r.delivered, r.before, r.after, r.executable, r.first], [4, 4, 2, 2, 2, 2]);
      assert.equal(band.claude.code.savings, null);
      assert.equal(band.claude.code.optimized.costPerSuccess, null);
    }
  }
});

test('correct guesses without receipt remain failures, including unrelated reads and test results', () => {
  for (const tools of [[], [{ tool: 'read_file', at: 1, ok: true, bytes: 70 }],
    [check(1, true, 6)], [{ ...access(1), ...missing }]]) {
    const report = edit(copy => {
      const t = find(copy, 'extraction-02');
      t.tools = tools;
      t.pass = false;
    });
    for (const view of [report, report.change]) {
      const group = view.results.observed.codex.extraction;
      const r = group.optimized;
      assert.deepEqual([r.first, r.correct, r.correctWithoutSource, r.consulted], [7, 8, 1, 5]);
      assert.equal(r.firstReads, tools[0]?.source ? 2 : 1);
      assert.equal(r.split.document.correctWithoutSource, 1);
      assert.equal(r.split.selfContained.correctWithoutSource, 0);
      assert.equal(group.lost, 1);
      assert.equal(group.meetsTarget, false);
      assert.equal(group.byRepeat[0].meetsTarget, false);
      assert.equal(group.byRepeat[1].meetsTarget, true);
    }
    assert.equal(report.guide.results.observed.codex.extraction.meetsTarget, true);
  }
});

test('equal pass counts cannot hide a matched loss or a decline in working repairs', () => {
  const report = edit(copy => {
    for (const [arm, id] of [['counts', '02'], ['optimized', '04']]) {
      const t = find(copy, 'extraction-' + id, arm);
      t.grade = t.pass = false;
    }
    const t = find(copy, 'code-02', 'counts');
    t.tools.push({ ...save, at: 1 });
    t.empty = false;
    t.executable = t.publicPassed = true;
  });
  const { extraction, code } = report.change.results.observed.codex;
  assert.deepEqual([extraction.lost, extraction.gained, extraction.meetsTarget], [1, 1, false]);
  assert.ok(extraction.savings > 0.3);
  assert.deepEqual([code.baseline.first, code.optimized.first, code.meetsTarget], [2, 2, false]);
  assert.ok(code.reasons.includes('Fewer working repairs.'));
});

test('a pre-edit failure must arrive by the first save proposal and a pass must follow the final save', () => {
  for (const change of [
    t => { t.tools[2].at = 2; },
    t => { t.tools[1].receivedAt = 4; },
    t => { Object.assign(t.tools[3], missing); },
    t => { t.tools.push({ ...save, at: 5 }); },
  ]) {
    assert.throws(() => edit(copy => change(find(copy, 'code-01'))), /verified repair/);
    const r = edit(copy => {
      const t = find(copy, 'code-01');
      change(t);
      t.grade = t.pass = false;
    }).results.observed.codex.code.optimized;
    assert.deepEqual([r.first, r.before + r.after, r.executable], [1, 3, 2]);
  }
});

test('2048 is inclusive on every known call, including partial bills', async () => {
  const interrupt = (copy, output) => {
    const t = find(copy, 'code-06', 'counts');
    const { id, calls } = t;
    calls[0].output = output;
    for (const key of Object.keys(t)) delete t[key];
    Object.assign(t, { id, calls, status: 'unmetered', problem: 'no-final' });
  };
  const report = edit(copy => interrupt(copy, 2048));
  const group = report.change.results.observed.codex.code;
  assert.equal(group.baseline.unknownCalls, 1);
  assert.equal(group.baseline.calls, 20);
  assert.equal(group.baseline.costPerSuccess, null);
  assert.equal(group.savings, null);
  assert.equal(report.guide.results.cold.codex.writing.inconclusive, true);
  assert.equal(report.results.cold.codex.writing.meetsTarget, true);
  assert.throws(() => edit(copy => interrupt(copy, 2049)), /2048/);
  assert.throws(() => edit(copy => { find(copy, 'code-01').calls.at(-1).output = 2049; }), /2048/);
  const raw = structuredClone(runs);
  raw[0].trials[0].calls[1].output = 2049;
  await assert.rejects(record(study, raw, panel), /2048/);
});

test('no arm can attach a preview or forge a receipt, vote, grade, usage or identity', () => {
  for (const arm of ['baseline', 'counts', 'optimized']) {
    assert.throws(() => edit(copy => { find(copy, 'writing-03', arm).tools[0].bytes++; }), /listing size/);
    assert.throws(() => edit(copy => { find(copy, 'writing-03', arm).tools[0].preview = 1; }), /tool fields/);
  }
  for (const mutate of [
    d => { d.blocks[2].planSha256 = 'other'; },
    d => { d.reviews.push(d.reviews[0]); },
    d => { find(d, 'writing-03').review = find(d, 'writing-02').review; },
    d => { find(d, 'writing-01').tools.push(access(1)); },
    d => { find(d, 'extraction-02').calls[0].cacheRead = -1; },
    d => { find(d, 'extraction-02').answer = 'private'; },
    d => { find(d, 'extraction-02').tools[0].receivedAt = 1; },
    d => { find(d, 'extraction-02').tools[0].receivedAt = 3; },
    d => { Object.assign(find(d, 'extraction-02').tools[0], missing); },
    d => { find(d, 'extraction-02').tools[0].bytes = 0; },
    d => { find(d, 'code-01').tools[1].passes = 6; },
    d => { find(d, 'code-01').publicPassed = false; },
    d => { find(d, 'code-01').executable = false; },
  ]) assert.throws(() => edit(mutate));
});
