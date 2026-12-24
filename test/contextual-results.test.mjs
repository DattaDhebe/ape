import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { studyScript, outcome } from '../scripts/export-contextual.mjs';
import { published } from '../eval/agent/contextual/evidence.mjs';
import { source } from '../eval/agent/contextual/run.mjs';

const read = async name => (await readFile(new URL('../docs/contextual/' + name, import.meta.url), 'utf8'))
  .replaceAll('\r\n', '\n');
const [html, script, view] = await Promise.all(['index.html', 'results.js', 'view.js'].map(read));
const data = JSON.parse(runInNewContext(script + '\nJSON.stringify(contextStudy)'));
const report = await published();
const evidence = JSON.parse(await source('evidence.json'));
const keys = ['code', 'extraction', 'classification', 'writing'];

function open(values = { contextStudy: data }) {
  const element = () => ({
    children: [], append(child) { this.children.push(child); },
    addEventListener(key, fn) { this[key] = fn; },
    replaceChildren() { this.children = []; },
    rows() { return this.children.map(tr => tr.children.map(td => td.textContent)); },
  });
  const ui = Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(([, id]) => [id, element()]));
  ui.study.hidden = true;
  for (const [k, v] of Object.entries({ agent: 'codex', work: 'all', round: '0', price: 'observed' })) ui[k].value = v;
  runInNewContext(view, { ...values, document: { getElementById: id => ui[id], createElement: element } });
  return ui;
}

test('the contextual page contains fixed outcomes and counts without source text or answers', async () => {
  assert.equal(script, await studyScript());
  assert.doesNotMatch(JSON.stringify(data), /request|answer|prompt|review|digest|\.local|public\/|function solve/i);
  assert.equal(open().study.hidden, false);
  assert.equal(open({}).study.hidden, true);
  for (const mutate of [rows => rows.pop(), rows => rows[0].trials[2].input = -1,
    rows => rows[0].trials.pop(), rows => rows[0].trials[1].result = 'unknown',
    rows => rows[1] = rows[0], rows => rows[0].trials[0].supplied = true]) {
    const contextStudy = structuredClone(data);
    mutate(contextStudy.claude);
    assert.equal(open({ contextStudy }).study.hidden, true);
  }
  assert.equal(outcome({ status: 'complete', grade: true }, { source: 'test' }), 'guess');
});

test('all 108 dashboard views match the original charges and paired results', () => {
  const ui = open();
  const views = [report.combined, report.installed, report.reference];
  const subsets = ['all', ...keys, 'docs', 'selected', 'miss', 'inline'];
  const pairs = [[0, 2], [0, 1], [1, 2]];
  const isDoc = row => !row.id.includes('-code-') && !row.id.endsWith('01');
  for (const agent of ['codex', 'claude']) for (const work of subsets) {
    for (const round of [0, 1, 2]) for (const price of ['observed', 'cold']) {
      for (const [k, v] of Object.entries({ agent, round, work, price })) ui[k].value = String(v);
      ui.work.change();
      const blocks = evidence.blocks.filter(b => b.agent === agent && (!round || round === b.repeat));
      assert.equal(ui.missing.hidden, !blocks.some(b => b.trials.some(r => r.status === 'unmetered')));
      const selected = new Set(blocks.flatMap(b => b.trials.filter(t => t.delivery).map(t => t.id)));
      const chosen = t => work === 'all' || t.id.split('-')[1] === work ||
        work === 'inline' && !isDoc(t) && !t.id.includes('-code-') ||
        isDoc(t) && (work === 'docs' || work === 'selected' && selected.has(t.id) || work === 'miss' && !selected.has(t.id));
      const totals = [];
      const usage = ui.usage.rows();
      const table = ui.outcomes.rows();
      for (const [i, arm] of ['baseline', 'counts', 'optimized'].entries()) {
        const rows = blocks.filter(b => b.arm === arm).flatMap(b => b.trials).filter(chosen);
        const first = rows.filter(t => t.pass).length;
        assert.equal(ui['bar' + i].max, rows.length);
        assert.equal(ui['bar' + i].value, first);
        assert.equal(table.length, rows.length);
        assert.equal(table.filter(t => t[3 + i] === 'Pass').length, first);
        const calls = rows.flatMap(r => r.calls);
        const sum = field => calls.reduce((n, c) => n + c[field], 0);
        const spend = (sum('input') + 4 * sum('output') +
          (price === 'cold' ? sum('cacheRead') + sum('cacheWrite') :
           .1 * sum('cacheRead') + 1.25 * sum('cacheWrite'))) / 1e6;
        const known = !rows.some(t => t.status === 'unmetered');
        const unit = first && known ? spend / first : null;
        totals.push(unit);
        const text = ui['price' + i].textContent;
        if (unit === null) assert.equal(text, 'Undefined');
        else assert.ok(Math.abs(Number(text.slice(1)) - unit) < 0.00000050001);
        const value = k => usage.find(row => row[0] === k)[i + 1];
        assert.equal(value('Metered calls'), String(calls.length));
        if (rows.some(isDoc)) {
          assert.equal(value('Source in opening request'), String(rows.filter(t => t.delivery).length));
          assert.equal(value('Source via tools'), String(rows.filter(t => t.lookup).length));
          assert.equal(value('Either route'), String(rows.filter(t => t.lookup || t.delivery).length));
        }
      }
      for (const [p, [i, j]] of pairs.entries()) {
        const [, wins, losses, displayed] = ui.pairs.rows()[p];
        if (!totals[i] || totals[j] === null) assert.equal(displayed, 'Undefined');
        else assert.ok(Math.abs(Number(displayed.slice(0, -1).replace('−', '-')) -
          100 * (1 - totals[j] / totals[i])) < .05001);
        if (work === 'all' || keys.includes(work)) {
          const group = views[p].results[price][agent][work];
          const row = round ? group.byRepeat[round - 1] : group;
          assert.equal(Number(wins), row.gained);
          assert.equal(Number(losses), row.lost);
        }
      }
    }
  }
});
