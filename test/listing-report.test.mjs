import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { blind } from '../eval/agent/report.mjs';
import { previewBytes } from '../eval/agent/listing/policy.mjs';
import { record, verify } from '../eval/agent/listing/report.mjs';

const load = async file => JSON.parse(await readFile(new URL('../eval/agent/listing/' + file, import.meta.url)));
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
  for (const arm of ['baseline', 'counts', 'optimized']) blocks.push({ agent, arm, repeat, schedule });
}
const study = { plan, blocks, items, planSha256: 'plan' };
const receipt = at => ({ received: true, receivedAt: at + 1 });
const missing = { received: false, receivedAt: null };
const check = (at, ok, passes) => ({ tool: 'check', at, ok, passes, bytes: 500, ...receipt(at) });
const save = { tool: 'write_file', at: 3, ok: true, bytes: 6 };
const access = (at, tool = 'read_file') => ({ tool, at, ok: true, bytes: 80, source: true, ...receipt(at) });

function trial({ agent, arm }, { id }) {
  const item = items.find(t => t.id === id);
  const call = { input: { baseline: 10000, counts: 1000, optimized: 100 }[arm],
    output: 10, cacheRead: 20, cacheWrite: 1, extraCost: 0 };
  const preview = arm === 'optimized' ? previewBytes(item) : 0;
  const bytes = Buffer.byteLength(Object.keys(item.files).sort().join('\n')) + preview;
  const list = { tool: 'list_files', at: 1, ok: true, bytes, ...(preview && { preview, ...receipt(1) }) };
  const row = { id, calls: [call], status: 'complete', answer: '', tools: [] };
  if (item.file) {
    if (agent === 'codex' && id.endsWith('01')) {
      row.tools = [list, check(2, false, 7), save, check(4, true, 8)];
      row.calls = Array(5).fill(call);
      row.answer = item.reference;
    }
    return row;
  }
  row.answer = item.rubric ? 'private writing ' + arm : typeof item.expected === 'string' ?
    item.expected : JSON.stringify(item.expected);
  if (item.inline) return row;
  row.calls = [call, call, call];
  row.tools = [list];
  if (!preview || id.endsWith('03')) row.tools.push(access(2, id.endsWith('04') ? 'search' : 'read_file'));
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

test('three comparisons share grades without counting preview delivery as an explicit lookup', () => {
  assert.equal(data.reviews.length, panel.length);
  assert.doesNotMatch(JSON.stringify(data), /private writing|public\/|function solve|request|answer|"digest"/i);
  const report = verify(study, data);
  for (const view of [report, report.guide, report.preview]) {
    for (const band of Object.values(view.results)) {
      const { extraction, classification, writing, code } = band.codex;
      for (const group of [extraction, classification, writing]) {
        assert.equal(group.meetsTarget, true);
        assert.equal(group.baseline.first, 8);
        assert.equal(group.optimized.first, 8);
        assert.equal(group.baseline.sent, 0);
        assert.equal(group.baseline.receivedReads, 6);
        assert.equal(group.baseline.toolCounts.search, 2);
        assert.equal(group.optimized.consulted, 6);
        assert.equal(group.optimized.toolCounts.list_files, 6);
        assert.equal(group.optimized.modelReads, view === report.guide ? 6 : 2);
        assert.equal(group.optimized.noLookup, view === report.guide ? 0 : 4);
        assert.equal(group.optimized.reads, view === report.guide ? 6 : 2);
        assert.equal(group.optimized.reread, view === report.guide ? 0 : 2);
        assert.equal(group.optimized.seen, view === report.guide ? 0 : 6);
        assert.equal(group.byRepeat[0].optimized.seen, view === report.guide ? 0 : 3);
      }
      assert.equal(code.meetsTarget, true);
      const r = code.optimized;
      assert.deepEqual([r.checks, r.delivered, r.before, r.after, r.executable, r.first], [4, 4, 2, 2, 2, 2]);
      assert.equal(band.claude.code.savings, null);
      assert.equal(band.claude.code.optimized.costPerSuccess, null);
      assert.equal(band.claude.code.meetsTarget, false);
    }
  }
  const expected = items.filter(t => t.workload === 'extraction').reduce((n, t) => n + previewBytes(t), 0);
  assert.equal(report.results.observed.codex.extraction.optimized.previewBytes, 2 * expected);
});

test('a correct guess, unrelated file or test run never supplies the required document', () => {
  for (const other of [[], [{ tool: 'read_file', at: 2, ok: true, bytes: 70 }],
    [check(2, true, 6)], [{ ...access(2), ...missing }]]) {
    const report = edit(copy => {
      const t = find(copy, 'extraction-02');
      Object.assign(t.tools[0], missing);
      t.tools.push(...other);
      t.pass = false;
    });
    const group = report.results.observed.codex.extraction;
    assert.equal(group.optimized.first, 7);
    assert.equal(group.lost, 1);
    assert.equal(group.meetsTarget, false);
    assert.equal(group.optimized.consulted, 5);
    assert.equal(group.optimized.delivered, Number(other[0]?.tool === 'check'));
    assert.equal(report.guide.results.observed.codex.extraction.meetsTarget, true);
  }
  const report = edit(copy => {
    const t = find(copy, 'extraction-02');
    Object.assign(t.tools[0], missing);
    t.tools.push(access(2, 'search'));
  });
  const group = report.results.observed.codex.extraction;
  assert.equal(group.optimized.first, 8);
  assert.equal(group.optimized.reread, 2);
  assert.equal(group.optimized.receivedReads, 3);
});

test('an unexposed repeat vetoes both preview comparisons and leaves the guide comparison intact', () => {
  const report = edit(copy => {
    for (const id of ['02', '03', '04']) {
      const t = find(copy, 'classification-' + id);
      Object.assign(t.tools[0], missing);
      if (t.tools.length === 1) t.tools.push(access(2));
    }
  });
  for (const view of [report, report.preview]) {
    const row = view.results.observed.codex.classification;
    assert.equal(row.optimized.first, 8);
    assert.equal(row.optimized.sent, 6);
    assert.equal(row.optimized.seen, 3);
    assert.equal(row.inconclusive, true);
    assert.equal(row.meetsTarget, false);
    assert.equal(row.byRepeat[0].inconclusive, true);
    assert.equal(row.byRepeat[1].meetsTarget, true);
  }
  assert.equal(report.guide.results.observed.codex.classification.meetsTarget, true);
});

test('a matching number of passes cannot offset a lost matched first pass or working repair', () => {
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
  const { extraction, code } = report.preview.results.observed.codex;
  assert.deepEqual([extraction.lost, extraction.gained, extraction.meetsTarget], [1, 1, false]);
  assert.ok(extraction.savings > 0.3);
  assert.deepEqual([code.baseline.first, code.optimized.first, code.meetsTarget], [2, 2, false]);
  assert.ok(code.reasons.includes('Fewer working repairs.'));
});

test('test credit requires an early receipt by the first save proposal and a pass after the last save', () => {
  for (const change of [
    t => { t.tools[2].at = 2; },
    t => { t.tools[1].receivedAt = 4; },
    t => { Object.assign(t.tools[3], missing); },
    t => { t.tools.push({ ...save, at: 5 }); },
  ]) {
    assert.throws(() => edit(copy => change(find(copy, 'code-01'))), /verified repair/);
    const group = edit(copy => {
      const t = find(copy, 'code-01');
      change(t);
      t.grade = t.pass = false;
    }).results.observed.codex.code;
    assert.equal(group.optimized.first, 1);
    assert.equal(group.optimized.before + group.optimized.after, 3);
    assert.equal(group.optimized.executable, 2);
  }
});

test('a partial bill retains earlier usage and disqualifies only comparisons involving that setup', () => {
  const report = edit(copy => {
    const t = find(copy, 'code-06', 'counts');
    const { id, calls } = t;
    for (const key of Object.keys(t)) delete t[key];
    Object.assign(t, { id, calls, status: 'unmetered', problem: 'no-final' });
  });
  const group = report.preview.results.observed.codex.code;
  assert.equal(group.baseline.unknownCalls, 1);
  assert.equal(group.baseline.calls, 20);
  assert.equal(group.baseline.costPerSuccess, null);
  assert.equal(group.savings, null);
  assert.equal(report.guide.results.cold.codex.writing.inconclusive, true);
  assert.equal(report.results.cold.codex.writing.meetsTarget, true);
});

test('reject forged tool identities, sizes, receipts, grades, votes and private text', () => {
  for (const mutate of [
    (p, r, c, d) => { d.blocks[0].arm = 'counts'; },
    (p, r, c, d) => { d.blocks[2].planSha256 = 'other'; },
    (p, r, c, d) => { d.reviews.push(d.reviews[0]); },
    (p, r, c, d) => { find(d, 'writing-03').review = find(d, 'writing-02').review; },
    (p, r, c, d) => { find(d, 'extraction-02', 'counts').tools[0] = p; },
    (p, r, c, d) => { find(d, 'writing-01').tools.push(access(1)); },
    (p, r, c, d) => { find(d, 'extraction-02').tools.unshift({ tool: 'search', ok: false, at: 1, bytes: 12 }); },
    (p, r, c, d) => { find(d, 'extraction-02').tools.push(p); },
    (p, r, c, d) => { find(d, 'extraction-02').calls[0].cacheRead = -1; },
    (p, r, c, d) => { find(d, 'extraction-02').answer = 'private'; },
    p => { p.preview++; p.bytes++; },
    p => { p.bytes--; },
    p => { delete p.preview; },
    p => { p.at = 0; },
    p => { p.source = true; },
    p => { p.receivedAt = p.at; },
    p => { p.receivedAt = 4; },
    p => { p.received = false; },
    p => { p.raw = 'private'; },
    p => { Object.assign(p, missing); },
    (p, r) => { r.ok = false; },
    (p, r) => { r.source = false; },
    (p, r) => { r.bytes = 0; },
    (p, r) => { r.receivedAt = null; },
    (p, r, c) => { c.tools[1].passes = 6; },
    (p, r, c) => { c.tools[3].passes = 7; },
    (p, r, c) => { c.tools[3].via = 'save'; },
    (p, r, c) => { c.tools[2].bytes++; },
    (p, r, c) => { c.tools[3].at = 2; },
    (p, r, c) => { c.publicPassed = false; },
    (p, r, c) => { c.executable = false; },
    (p, r, c) => { c.tools.push(check(4, false, 7)); },
  ]) {
    assert.throws(() => edit(d => mutate(find(d, 'extraction-02').tools[0],
      find(d, 'extraction-03').tools[1], find(d, 'code-01'), d)));
  }
});
