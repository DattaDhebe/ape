import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { blind } from '../eval/agent/report.mjs';
import { protocol, source } from '../eval/agent/preview/run.mjs';
import { inspect, record, verify } from '../eval/agent/preview/report.mjs';
import { receipts } from '../eval/agent/preview/receipt.mjs';
import { previewScript, summarize } from '../scripts/export-preview.mjs';
import { tables } from '../eval/agent/preview/tables.mjs';
import { repairPreview } from '../profiles/repair-preview.mjs';
import { approvedCases } from '../eval/agent/changes/cases.mjs';
import math from '../docs/reporter/preview-math.js';

const study = await protocol();
const item = study.items[0];
const list = Object.keys(item.files).sort().join('\n');
const result = text => ({ isError: false, content: [{ type: 'text', text }] });

async function example() {
  const adapter = repairPreview({
    approved: true, shareSource: true, shareExamples: true,
    target: item.file, read: () => item.files[item.file], publicCases: approvedCases(item.publicTests),
    check: () => ({ counts: { total: 8, passed: 7, failed: 1, todo: 0, skipped: 0, cancelled: 0 }, publicPasses: '01' }),
  });
  const response = await adapter.afterTool('list_files', undefined, result(list));
  assert.equal(response.attached, true);
  const text = response.result.content[0].text;
  const digest = createHash('sha256').update(text).digest('hex');
  const tools = [
    { tool: 'list_files', at: 1, ok: true, bytes: Buffer.byteLength(list) },
    { tool: 'check', via: 'list', at: 1, ok: false, bytes: Buffer.byteLength(text) - Buffer.byteLength(list),
      passes: 7, publicPasses: '01', digest },
  ];
  return { text, tools };
}

test('only the right native listing and complete result can prove delivery before the edit', async () => {
  const { text, tools } = await example();
  const call = 'mcp__repo__list_files';
  for (const agent of ['codex', 'claude']) {
    for (const [name, id, payload, turn, expected] of [
      [call, 'a', text, 2, true],
      [call, 'b', text, 2, false],
      ['mcp__repo__read_file', 'a', text, 2, false],
      [call, 'a', list, 2, false],
      [call, 'a', text, 3, true],
    ]) {
      const events = receipts(agent);
      const body = agent === 'codex' ? { input: [
        { type: 'function_call', call_id: 'a', name },
        { type: 'function_call_output', call_id: id, output: 'Wall time: 0.1 seconds\nOutput:\n' + payload },
      ] } : { messages: [
        { role: 'assistant', content: [{ type: 'tool_use', id: 'a', name }] },
        { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: result(payload).content }] },
      ] };
      events.observe(body, turn);
      events.observe(body, turn + 1);
      const marked = events.mark(tools);
      assert.equal(marked[1].received, expected);
      assert.equal(marked[1].receivedAt, expected ? turn : null);
      assert.ok(!Object.hasOwn(marked[1], 'digest'));
      const trial = { tools: [...marked, { tool: 'write_file', at: 2, ok: true }] };
      const checked = inspect(item, trial, 'optimized');
      assert.equal(checked.preview, true);
      assert.equal(checked.timely, expected && turn === 2);
      assert.throws(() => inspect(item, trial, 'read'));
      assert.throws(() => inspect(item, trial, 'baseline'));
      assert.throws(() => events.mark([...tools, tools[1]]));
    }
  }
});

test('synthetic trials preserve denominators with no passes, failed reports and invalid receipts', async () => {
  const { tools } = await example();
  const fixture = receipts('codex').mark(tools);
  const calls = [{ input: 12, output: 3, cacheRead: 2, cacheWrite: 0, extraCost: 0 }];
  const runs = study.blocks.map(b => ({ trials: b.schedule.map(({ id }) => ({
    id, status: 'complete', answer: id.includes('writing') ? 'Synthetic reply' : '',
    consulted: false, calls, tools: id === item.id && b.arm === 'optimized' ? fixture : [],
  })) }));
  const panel = blind(study.items, runs).map(r => ({ ...r, votes: ['0000', '0000', '0000'], checks: '0000' }));
  const data = await record(study, runs, panel);
  const report = summarize(study, data);
  const stats = () => math.previewStats(report, 'claude', 'all', 0, 'cold');
  const comparison = stats();
  assert.deepEqual(comparison.savings, [null, null, null]);
  assert.equal(comparison.sides[2].attempts, 36);
  assert.equal(comparison.sides[2].costPerSuccess, null);
  assert.equal(comparison.sides[2].variableCost, 36 * 26 / 1e6);
  assert.equal(comparison.sides[2].listings, 2);
  assert.equal(comparison.sides[2].previewsSeen, 0);
  assert.equal(comparison.sides[2].fullReads, 0);
  assert.ok(comparison.inconclusive);
  report.agents.claude.rows[0].arms[2].previewsSeen = 1;
  assert.throws(stats);
  for (const corrupt of [
    t => { t.tools[1].bytes++; }, t => t.tools.pop(),
    t => { t.tools[1].via = 'read'; }, t => { t.tools[1].publicPasses = '10'; },
    t => { t.tools[1].receivedAt = 1; }, t => { t.tools[0].bytes++; },
    t => { t.answer = 'private answer'; }, t => { t.tools[1].digest = 'private digest'; },
  ]) {
    const copy = structuredClone(data);
    corrupt(copy.blocks.find(b => b.arm === 'optimized').trials.find(t => t.id === item.id));
    assert.throws(() => verify(study, copy));
  }
});

const read = name => source('../../../docs/reporter/' + name);
const [html, view, base, mathSource] = await Promise.all(
  ['preview.html', 'preview.js', 'signal-stat.js', 'preview-math.js'].map(read));

function page(apePreview) {
  const element = () => ({
    children: [], append(e) { this.children.push(e); }, replaceChildren() { this.children.length = 0; },
    addEventListener(event, fn) { this[event] = fn; },
    column(label) {
      return this.children.find(row => row.children[0].textContent === label).children.slice(1).map(c => c.textContent);
    },
  });
  const ui = Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(([, id]) => [id, element()]));
  ui.dashboard.hidden = true;
  ui.listing.textContent = html.match(/<span id="listing">([^<]+)<\/span>/)[1];
  ui['mode-preview'].checked = true;
  for (const [id, value] of Object.entries({ agent: 'codex', workload: 'code', repeat: '0', cache: 'observed' })) {
    ui[id].value = value;
  }
  runInNewContext([base, mathSource, view].join('\n'), {
    apePreview, document: { getElementById: id => ui[id], createElement: element },
  });
  return ui;
}

test('the offline example preserves both requirements and distinguishes manual and automatic checks', () => {
  const ui = page();
  assert.equal(ui.dashboard.hidden, true);
  for (const [i, mode] of ['manual', 'read', 'preview'].entries()) {
    for (const key of ['manual', 'read', 'preview']) ui['mode-' + key].checked = key === mode;
    ui['mode-' + mode].change();
    assert.equal(ui.steps.textContent, (3 - i) + ' tool request' + (i === 2 ? '' : 's'));
    assert.equal(ui.source.hidden, i === 2);
    assert.equal(ui.checks.hidden, i !== 0);
    assert.equal(ui.listing.textContent.includes('File preview'), i === 2);
    assert.equal(ui.listing.textContent.includes('Public case 1 failed'), i === 2);
    assert.equal(ui.contents.textContent.includes('Public case 1 failed'), i === 1);
    ui['break-repeat'].click();
    assert.equal(ui.passes.textContent, '1 of 2 passed');
    assert.equal(ui['repeat-test'].textContent, 'Fail');
    assert.equal(ui.feedback.textContent.startsWith('Manual'), i === 0);
    ui.fix.click();
    assert.equal(ui.passes.textContent, '2 of 2 passed');
    assert.match(ui.feedback.textContent, /^Manual/);
    ui.reset.click();
    assert.equal(ui.minutes.textContent, '10');
  }
});

test('all 60 offline views reconcile public receipts, paired passes, prices and working fixes', async () => {
  const data = JSON.parse(await source('evidence.json'));
  const summary = summarize(study, data);
  assert.equal(tables(summary), await source('results.md'));
  const browser = await read('preview-data.js');
  assert.equal(browser, previewScript(summary));
  assert.doesNotMatch(browser, /prompt|answer|rubric|\.local|function solve|publicPasses|digest|path/);
  const parsed = JSON.parse(runInNewContext(browser + '\nJSON.stringify(apePreview)'));
  assert.deepEqual(parsed, summary);
  const ui = page(parsed);
  for (const agent of ['claude', 'codex']) for (const workload of ['all', ...study.plan.workloads]) {
    for (const repeat of [0, 1, 2]) for (const cache of ['observed', 'cold']) {
      for (const [key, value] of Object.entries({ agent, workload, repeat, cache })) ui[key].value = String(value);
      ui.cache.change();
      assert.equal(ui.dashboard.hidden, false);
      const { sides, lost, gained } = math.previewStats(parsed, agent, workload, repeat, cache);
      const items = study.items.filter(t => workload === 'all' || t.workload === workload).map(t => t.id);
      const attempts = ['baseline', 'read', 'optimized'].map(arm =>
        data.blocks.filter(b => b.agent === agent && b.arm === arm && (!repeat || repeat === b.repeat))
          .flatMap(b => b.trials.filter(t => items.includes(t.id))));
      const column = label => ui.performance.column(label);
      sides.forEach((side, i) => {
        const trials = attempts[i];
        const receipts = trials.flatMap(t => t.tools ?? []);
        const saved = trials.map(t => t.tools?.find(a => a.ok && a.tool === 'write_file')).filter(Boolean);
        const passed = trials.filter(t => t.pass).length;
        assert.equal(side.first, passed);
        assert.equal(column('First passes')[i], passed + ' of ' + trials.length);
        assert.equal(side.executable, trials.filter(t => t.executable).length);
        assert.equal(side.publicOnly, trials.filter(t => t.publicPassed && !t.executable).length);
        assert.equal(side.fullReads, receipts.filter(t => t.tool === 'read_file' && t.target && t.ok).length);
        assert.equal(side.listings, receipts.filter(t => t.via === 'list').length);
        assert.equal(side.previewsSeen, receipts.filter(t => t.via === 'list' && t.received).length);
        assert.equal(side.saves, saved.length);
        assert.equal(side.toSave, saved.reduce((n, t) => n + t.at, 0));
        const units = trials.flatMap(t => t.calls).reduce((n, c) => n + c.extraCost * 1e8 +
          c.input * 100 + c.output * 400 + c.cacheRead * (cache === 'cold' ? 100 : 10) +
          c.cacheWrite * (cache === 'cold' ? 100 : 125), 0);
        const cost = units / 1e8;
        assert.ok(Math.abs(cost - side.variableCost) < 1e-12);
        const unknown = trials.filter(t => t.status === 'unmetered').length;
        assert.equal(side.unknownCalls, unknown);
        const micros = Math.round(units / (100 * passed));
        assert.equal(column('Cost per success')[i], unknown || !passed ? 'Undefined' : '$' + (micros / 1e6).toFixed(6));
      });
      const loss = (a, b) => attempts[a].filter((t, index) => t.pass && !attempts[b][index].pass).length;
      [[0, 1], [0, 2], [1, 2]].forEach(([a, b], i) => {
        assert.equal(lost[i], loss(a, b));
        assert.equal(gained[i], loss(b, a));
        assert.equal(ui['pairs-' + i].textContent, 'First passes gained ' + gained[i] + ' · Lost ' + lost[i]);
      });
    }
  }
  parsed.agents.codex.rows[0].arms[0].listings = 1;
  assert.equal(page(parsed).dashboard.hidden, true);
});
