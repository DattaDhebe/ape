import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { studyScript, outcome } from '../scripts/export-grounded.mjs';
import { published } from '../eval/agent/grounded/evidence.mjs';
import { source } from '../eval/agent/grounded/run.mjs';

const read = async name => (await readFile(new URL('../docs/grounded/' + name, import.meta.url), 'utf8'))
  .replaceAll('\r\n', '\n');
const [html, script, view] = await Promise.all(['index.html', 'results.js', 'view.js'].map(read));
const data = JSON.parse(runInNewContext(script + '\nJSON.stringify(guideStudy)'));
const report = await published();
const keys = ['code', 'extraction', 'classification', 'writing'];

function open(values = { guideStudy: data }) {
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

test('public guide page exports just the two rules, fixed outcomes and checked counts', async () => {
  assert.equal(script, await studyScript());
  assert.doesNotMatch(JSON.stringify(data.results), /request|answer|prompt|review|digest|\.local|public\/|function solve/i);
  const ui = open();
  for (const [field, name] of [['current', 'coding'], ['short', 'grounded']]) {
    const rule = (await source('../../../profiles/' + name + '.md')).trim();
    assert.equal(ui[field].textContent, rule);
    assert.ok(html.includes(Buffer.byteLength(rule) + ' bytes'));
  }
  assert.equal(ui.study.hidden, false);
  assert.equal(ui.fallback.hidden, true);
  assert.deepEqual(ui.outcomes.rows().map(r => r[0]).slice(0, 6),
    ['Repair 01', 'Repair 02', 'Repair 03', 'Repair 04', 'Repair 05', 'Repair 06']);
});

test('the first unmet requirement is visible even if the answer would pass on its own', () => {
  const document = { workload: 'classification', inline: false };
  const row = { status: 'complete', grade: true, pass: false, tools: [] };
  assert.equal(outcome(row, document), 'guess');
  assert.equal(outcome({ ...row, grade: false }, document), 'missing');
  assert.equal(outcome({ ...row, grade: false, tools: [{ source: true, received: true }] }, document), 'wrong');
  assert.equal(outcome({ ...row, status: 'unmetered' }, document), 'unmetered');
  assert.equal(outcome({ ...row, executable: true }, { workload: 'code' }), 'unverified');
  assert.equal(outcome({ ...row, empty: true }, { workload: 'code' }), 'unsaved');
});

test('all 60 selections match the frozen scorer, including failures, both prices and every paired loss', () => {
  const ui = open();
  const views = [report, report.guide, report.change];
  const sum = (rows, k) => rows.reduce((n, r) => n + r[k], 0);
  for (const agent of ['codex', 'claude']) for (const work of ['all', ...keys]) {
    for (const round of [0, 1, 2]) for (const price of ['observed', 'cold']) {
      for (const [k, v] of Object.entries({ agent, round, work, price })) ui[k].value = String(v);
      ui.work.change();
      const selected = work === 'all' ? keys : [work];
      const groups = views.map(v => selected.map(k => {
        const g = v.results[price][agent][k];
        return round ? g.byRepeat.find(r => r.repeat === round) : g;
      }));
      const columns = [groups[0].map(g => g.baseline), groups[1].map(g => g.optimized), groups[0].map(g => g.optimized)];
      const costs = [];
      const table = ui.outcomes.rows();
      const usage = ui.usage.rows();
      for (const [i, rows] of columns.entries()) {
        const first = sum(rows, 'first');
        assert.equal(ui['bar' + i].value, first);
        assert.equal(ui['bar' + i].max, sum(rows, 'attempts'));
        assert.equal(table.length, sum(rows, 'attempts'));
        assert.equal(table.filter(r => r[2 + i] === 'Pass').length, first);
        assert.equal(table.filter(r => r[2 + i] === 'Usage missing').length, sum(rows, 'unknownCalls'));
        const documents = rows.filter(row => row.split.document);
        for (const [label, subset] of [['Self-contained tasks passed', 'selfContained'], ['Document tasks passed', 'document']]) {
          const row = usage.find(r => r[0] === label);
          if (!documents.length) assert.equal(row, undefined);
          else {
            const groups = documents.map(r => r.split[subset]);
            assert.equal(row[i + 1], sum(groups, 'first') + '/' + sum(groups, 'attempts'));
          }
        }
        for (const [label, k] of [['Metered calls', 'calls'], ['Fresh input', 'input'], ['Output', 'output'],
          ['First action read the target', 'firstReads'], ['Sessions receiving source text', 'consulted'],
          ['Test runs', 'checks']]) {
          assert.equal(usage.find(r => r[0] === label)[i + 1], sum(rows, k).toLocaleString('en-US'));
        }
        const cost = !first || sum(rows, 'unknownCalls') ? null : sum(rows, 'variableCost') / first;
        costs.push(cost);
        const shown = ui['price' + i].textContent;
        if (cost === null) assert.equal(shown, 'Undefined');
        else assert.ok(Math.abs(Number(shown.slice(1)) - cost) < 0.000000500001);
      }
      for (const [p, [i, j]] of [[0, 2], [0, 1], [1, 2]].entries()) {
        const [, gained, lost, savings, goal] = ui.pairs.rows()[p];
        assert.equal(Number(gained), sum(groups[p], 'gained'));
        assert.equal(Number(lost), sum(groups[p], 'lost'));
        if (costs[i] === null || costs[j] === null) assert.equal(savings, 'Undefined');
        else assert.ok(Math.abs(Number(savings.slice(0, -1).replace('−', '-')) -
          100 * (1 - costs[j] / costs[i])) < 0.05001);
        const decisions = selected.map(key => {
          const rows = ['observed', 'cold'].map(price => views[p].results[price][agent][key]);
          return rows.some(g => g.inconclusive) ? 'Inconclusive' : rows.every(g => g.meetsTarget) ? 'Met' : 'Missed';
        });
        if (work === 'all') {
          const pending = decisions.filter(v => v === 'Inconclusive').length;
          assert.equal(goal, decisions.filter(v => v === 'Met').length + ' of 4 met' +
            (pending ? ', ' + pending + ' inconclusive' : ''));
        } else assert.equal(goal, decisions[0]);
      }
    }
  }
});

test('the combined view distinguishes missing evidence from a missed target', () => {
  const guideStudy = structuredClone(data);
  for (const k of keys) guideStudy.results.codex[k].verdicts = ['Inconclusive', 'Missed', 'Met'];
  assert.deepEqual(open({ guideStudy }).pairs.rows().map(r => r[4]),
    ['0 of 4 met, 4 inconclusive', '0 of 4 met', '4 of 4 met']);
});

test('no comparison appears for incomplete or malformed published totals', () => {
  assert.ok(open({}).study.hidden);
  for (const mutate of [d => d.verdicts.pop(), d => d.rounds.pop(), d => d.rounds[0][0].attempts++,
    d => d.rounds[0][0].outcomes[0] = 'unknown', d => d.rounds[1][2].first++, d => d.rounds[1][2].calls = -1]) {
    const guideStudy = structuredClone(data);
    mutate(guideStudy.results.claude.code);
    assert.ok(open({ guideStudy }).study.hidden);
  }
});
