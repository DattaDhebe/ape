import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { protocol, source } from '../eval/agent/signal/run.mjs';
import { verify, inspect, record } from '../eval/agent/signal/report.mjs';
import { blind } from '../eval/agent/report.mjs';
import { signalScript, summarize } from '../scripts/export-signal.mjs';
import { approvedCases } from '../eval/agent/changes/cases.mjs';
import { caseNote } from '../profiles/check-changes.mjs';
import math from '../docs/reporter/signal-stat.js';
import { testLine } from '../profiles/verified-save.mjs';

const study = await protocol();
const example = study.items[0];
const read = file => source('../../../docs/reporter/signal' + file);
const [html, view, calculator] = await Promise.all(['.html', '.js', '-stat.js'].map(read));

function open(apeSignal) {
  const element = () => ({
    children: [], append(child) { this.children.push(child); }, replaceChildren() { this.children = []; },
    addEventListener(name, fn) { this[name] = fn; },
    table() { return this.children.map(row => row.children.map(cell => cell.textContent)); },
  });
  const ui = Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(([, id]) => [id, element()]));
  ui.dashboard.hidden = true;
  ui.note.textContent = html.match(/<span id="note">([^<]*)<\/span>/)[1];
  ui['show-example'].checked = true;
  for (const [id, value] of Object.entries({ agent: 'codex', workload: 'code', repeat: '0', cache: 'observed' })) {
    ui[id].value = value;
  }
  runInNewContext(calculator + '\n' + view, { apeSignal, document: { getElementById: id => ui[id], createElement: element } });
  return ui;
}

test('a check result received after the call proposing the first edit is too late to count', () => {
  const counts = { total: 8, failed: 1, passed: 7, skipped: 0, cancelled: 0, todo: 0 };
  const note = caseNote(approvedCases(example.publicTests), undefined, { counts, publicPasses: '01' });
  const bytes = Buffer.byteLength('\n' + testLine(counts, 'current'));
  const check = { tool: 'check', via: 'read', passes: 7, publicPasses: '01', received: true,
    receivedAt: 2, bytes: bytes + Buffer.byteLength(note) };
  const tools = [check, { tool: 'write_file', at: 2, ok: true }];
  const seen = inspect(example, { tools }, 'optimized');
  assert.equal(seen.timely, true);
  assert.equal(seen.trial.tools[0].bytes, bytes);
  assert.equal(inspect(example, { tools }, 'counts').bytes, 0);
  check.receivedAt = 3;
  assert.equal(inspect(example, { tools }, 'optimized').timely, false);
  assert.equal(inspect(example, { tools: [check] }, 'optimized').timely, false);
  check.publicPasses = '10';
  assert.throws(() => inspect(example, { tools }, 'optimized'));
});

test('the same anonymized review remains attached to shared answers while unique answers stay separate', async () => {
  const runs = study.blocks.map(b => ({ trials: b.schedule.map(({ id }) => ({
    id, status: 'complete', answer: id.includes('writing') ? 'Synthetic reply ' + (b.repeat === 1 ? b.arm : '') : '',
    consulted: false, tools: [], calls: [{ input: 12, output: 3, cacheRead: 2, cacheWrite: 0, extraCost: 0 }],
  })) }));
  const panel = blind(study.items, runs).map(r => ({ ...r, votes: ['0000', '0000', '0000'], checks: '0000' }));
  const data = await record(study, runs, panel);
  assert.equal(data.reviews.length, 16);
  assert.equal(data.blocks.length, 12);
  const report = summarize(study, data);
  assert.equal(report.agents.claude.qualified, false);
  const sample = math.signalStats(report, 'claude', 'all', 0, 'cold');
  assert.deepEqual(sample.savings, [null, null, null]);
  assert.equal(sample.sides[2].attempts, 36);
  assert.equal(sample.sides[2].costPerSuccess, null);
  assert.equal(sample.sides[2].variableCost, 36 * 26 / 1e6);
  assert.ok(sample.inconclusive);
  const ui = open(report);
  assert.equal(ui.dashboard.hidden, false);
  assert.equal(ui['cost-1'].textContent, 'Cost change undefined');
  assert.equal(ui.missing.hidden, false);
  // Stress the viewer in isolation. One missing charge must suppress
  // comparisons to that setup, including when other projects passed.
  const interrupted = structuredClone(report);
  const { rows, uncertain } = interrupted.agents.codex;
  for (const a of rows[0].arms) a.pass = a.working = a.after = true;
  Object.assign(rows[0].arms[2], { start: true, seen: true, required: true, early: true,
    save: true, savedSeen: true });
  uncertain.observed.code[0] = [false, true];
  const stats = () => math.signalStats(interrupted, 'codex', 'code', 0, 'observed');
  assert.deepEqual(stats().flagged, [false, true, true]);
  assert.equal(stats().sides[2].requestedEarly, 1);
  assert.equal(stats().sides[2].savedSeen, 1);
  assert.equal(stats().sides[2].manualCredit, 0);
  assert.match(open(interrupted)['cost-1'].textContent, /inconclusive/);
  rows[2].arms[1].unknown = true;
  assert.deepEqual(stats().savings, [null, 0, null]);
  assert.ok(stats().flagged.every(Boolean));
  const partial = open(interrupted);
  assert.equal(partial.performance.table()[2][2], 'Undefined');
  assert.match(partial.performance.table()[3][2], /^≥ /);
  assert.match(partial.missing.textContent, /Missing usage for Counts/);
  report.agents.codex.rows[0].arms.pop();
  assert.equal(open(report).dashboard.hidden, true);
  const wrong = structuredClone(data);
  wrong.blocks[1].arm = 'optimized';
  assert.throws(() => verify(study, wrong));
  data.reviews.push(['0000', '0000', '0000']);
  assert.throws(() => verify(study, data));
});

test('offline exercise shows the first failure and distinguishes a regression from a recovery', () => {
  const ui = open();
  assert.equal(ui.dashboard.hidden, true);
  assert.match(ui.note.textContent, /Public case 1 failed .*"minutes","expected":15/);
  ui['show-example'].checked = false;
  ui['show-example'].change();
  assert.equal(ui.note.textContent, '');
  assert.equal(ui.passes.textContent, '1 of 2 passed');
  assert.equal(ui['interval-test'].textContent, 'Fail');
  ui.advance.click();
  assert.equal(ui.passes.textContent, '1 of 2 passed');
  assert.equal(ui['repeat-test'].textContent, 'Fail');
  ui.advance.click();
  assert.equal(ui.passes.textContent, '2 of 2 passed');
  ui.advance.click();
  assert.equal(ui.minutes.textContent, '10');
});

test('offline viewer and tables reproduce verified first passes, usage and costs for all 60 views', async () => {
  const evidence = JSON.parse(await source('evidence.json'));
  const summary = summarize(study, evidence);
  const { tables } = await import('../eval/agent/signal/tables.mjs');
  assert.equal(await tables(), await source('results.md'));
  const code = await read('-data.js');
  assert.equal(code, await signalScript());
  assert.doesNotMatch(code, /request|prompt|answer|rubric|\.local|function solve|publicPasses/);
  const data = JSON.parse(runInNewContext(code + '\nJSON.stringify(apeSignal)'));
  assert.deepEqual(data, summary);
  const ui = open(data);
  assert.equal(ui.dashboard.hidden, false);
  let count = 0;
  for (const agent of ['codex', 'claude']) for (const workload of [...study.plan.workloads, 'all']) {
    for (const repeat of [0, 1, 2]) for (const cache of ['observed', 'cold']) {
      for (const [name, value] of Object.entries({ agent, workload, repeat, cache })) ui[name].value = String(value);
      ui.agent.change();
      assert.equal(ui.dashboard.hidden, false);
      const rows = ui.performance.table();
      const selected = evidence.blocks.filter(b => b.agent === agent && (!repeat || b.repeat === repeat));
      const { sides, savings, lost, gained } = math.signalStats(data, agent, workload, repeat, cache);
      const outcomes = [];
      for (const [i, arm] of ['baseline', 'counts', 'optimized'].entries()) {
        const attempts = selected.filter(b => b.arm === arm).flatMap(b => b.trials)
          .filter(t => workload === 'all' || t.id.split('-')[1] === workload);
        const calls = attempts.flatMap(t => t.calls);
        const first = attempts.filter(t => t.pass).length;
        const missing = attempts.filter(t => t.status === 'unmetered').length;
        const price = calls.reduce((n, c) => n + (c.input + 4 * c.output +
          (cache === 'cold' ? c.cacheRead + c.cacheWrite : 0.1 * c.cacheRead + 1.25 * c.cacheWrite)) / 1e6, 0);
        assert.ok(Math.abs(price - sides[i].variableCost) < 1e-12);
        assert.equal(rows[0][i + 1], first + ' of ' + attempts.length);
        const cost = first && !missing ? price / first : null;
        if (cost === null) assert.equal(sides[i].costPerSuccess, null);
        else assert.ok(Math.abs(sides[i].costPerSuccess - cost) < 1e-12);
        assert.equal(rows[2][i + 1], cost === null ? 'Undefined' : '$' + sides[i].costPerSuccess.toFixed(5));
        assert.equal(sides[i].unknownCalls, missing);
        assert.equal(sides[i].calls, calls.length);
        assert.equal(sides[i].executable, attempts.filter(t => t.executable).length);
        const working = attempts.filter(t => t.executable).length;
        if (workload === 'code' && working && !missing) {
          assert.ok(Math.abs(sides[i].costPerWorkingFile - price / working) < 1e-12);
          assert.equal(ui.activity.table().at(-1)[i + 1], '$' + (price / working).toFixed(5));
        } else assert.equal(sides[i].costPerWorkingFile, null);
        assert.equal(sides[i].consulted, attempts.filter(t => t.consulted).length);
        assert.equal(sides[i].manual, attempts.flatMap(t => t.tools ?? [])
          .filter(t => t.tool === 'check' && !t.via && t.passes !== undefined).length);
        outcomes.push(attempts.map(t => !!t.pass));
      }
      for (const [i, [a, b]] of [[0, 1], [0, 2], [1, 2]].entries()) {
        assert.equal(gained[i], outcomes[b].filter((ok, j) => ok && !outcomes[a][j]).length);
        assert.equal(lost[i], outcomes[a].filter((ok, j) => ok && !outcomes[b][j]).length);
        assert.equal(ui['pairs-' + i].textContent, 'First passes gained ' + gained[i] + ' · Lost ' + lost[i]);
        if (savings[i] === null) assert.equal(ui['cost-' + i].textContent, 'Cost change undefined');
      }
      count++;
    }
  }
  assert.equal(count, 60);
  const note = evidence.blocks.find(b => b.arm === 'optimized' && b.trials.some(t => t.tools?.some(a => a.via === 'read')));
  if (note) {
    const check = note.trials.flatMap(t => t.tools ?? []).find(a => a.via === 'read');
    check.bytes--;
    assert.throws(() => verify(study, evidence));
  }
});
