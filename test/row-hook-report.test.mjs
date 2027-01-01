import assert from 'node:assert/strict';
import test from 'node:test';
import { readText } from '../eval/run.mjs';
import { protocol, screen } from '../eval/agent/row-hook/run.mjs';
import { grade } from '../eval/agent/row-hook/review.mjs';
import { artifacts, breakdown } from '../eval/agent/row-hook/report.mjs';
import { summarize } from '../docs/row-hook/score.mjs';
import { interruptions, metered, pairedRestarts } from '../docs/row-hook/coverage.mjs';

const base = new URL('../eval/agent/row-hook/', import.meta.url);
const read = path => readText(new URL(path, base));
const docs = '../../../docs/row-hook/';
const study = await protocol();
const { selected } = screen(study);
const call = () => ({ input: 80, output: 4, cacheRead: 40, cacheWrite: 4, extraCost: 0 });

function practice() {
  const trials = study.blocks.flatMap(({ agent, arm, round, schedule }) => schedule.map(task => {
    const { id, workload, language } = task;
    const edit = workload === 'code', active = arm === 'optimized' && selected.includes(id);
    const tools = edit ? ['write_file', 'check'] : workload === 'extraction' && !active ? ['read_file'] : [];
    return { agent, arm, round, id, workload, language, active, status: 'complete', matched: true,
      calls: Array.from({ length: tools.length + 1 }, call), tools: tools.map(tool => ({ tool, ok: true })),
      edited: edit, working: edit, verified: edit,
      answer: workload === 'writing' ? 'private practice ' + language : task.expected ?? 'fixed' };
  }));
  const ballots = ['1111', '1101', '1110'].map(v => ({ W01: v, W02: v }));
  return grade(study, trials, ballots);
}

test('the report separates eligible and fallback lookups while keeping both in every extraction comparison', async () => {
  const data = practice();
  const files = await artifacts(data);
  assert.deepEqual([...files.keys()], ['evidence.json', 'results.md', docs + 'attempts.csv', docs + 'data.mjs']);
  assert.deepEqual(JSON.parse(files.get('evidence.json')), data);
  const page = JSON.parse(files.get(docs + 'data.mjs').slice('export default '.length, -2));
  assert.deepEqual(page, { rows: data.rows, selected: ['en-1', 'en-3', 'fr-1'], controls: 72 });
  const md = files.get('results.md');
  assert.ok(md.includes('English 2/4, Spanish 0/4, French 1/4'));
  assert.ok(md.includes('missed that requirement'));
  assert.ok(md.includes('| extraction | Hook | 24/24 | 24/24 | 42 | 18 |'));
  assert.ok(md.includes('| eligible | Baseline | 6/6 | 6/6 | 12 | 6 |'));
  assert.ok(md.includes('| eligible | Hook | 6/6 | 6/6 | 6 | 0 |'));
  assert.ok(md.includes('| fallback | Hook | 18/18 | 18/18 | 36 | 18 |'));
  assert.equal(md.match(/\| Descriptive \|/g).length, 18);
  assert.ok(md.includes('| English | 1 | 4/4 → 4/4 | 0 / 0 | 8 → 6 | 4 → 2 | $0.0002100 → $0.0001575 | 25.00% less | $0.0002820 → $0.0002115 | 25.00% less | Descriptive |'));
  for (const output of files.values()) assert.doesNotMatch(output, /private practice|stock\.json|"opening"|"request"/);
});

test('metered failures stay in spend and equal pass counts do not cancel losses', async () => {
  const data = practice();
  const rows = data.rows.filter(r => r.agent === 'codex' && r.round === 1 && r.workload === 'extraction');
  const lost = rows.find(r => r.arm === 'optimized' && r.id === 'en-1');
  lost.passed = false;
  lost.status = 'limit';
  lost.calls[0].output = study.plan.output;
  rows.find(r => r.arm === 'baseline' && r.id === 'en-3').passed = false;
  const md = (await artifacts(data)).get('results.md');
  assert.ok(md.includes('| extraction | 1 | 11/12 → 11/12 | 1 / 1 |'));
  assert.ok(md.includes('| 0 | 1 | 1 | $0.0021370 | $0.0021730 |'));
  const group = rows.filter(r => r.arm === 'optimized');
  const b = breakdown(group);
  assert.equal(b.nCalls, 21);
  assert.equal(b.unit, (20 * 105 + 2137) / 1e6 / 11);
  assert.equal(b.fullUnit, (20 * 141 + 2173) / 1e6 / 11);
});

test('unmetered dispatches and unmatched inputs withhold changes and zero passes have no unit cost', async () => {
  const data = practice();
  const rows = data.rows.filter(r => r.agent === 'codex' && r.workload === 'extraction');
  const lost = rows.find(r => r.arm === 'optimized' && r.id === 'en-1');
  Object.assign(lost, { status: 'unmetered', passed: false });
  for (const row of rows.filter(r => r.id === 'es-1')) row.matched = false;
  for (const row of rows.filter(r => r.arm === 'optimized' && r.language === 'fr')) row.passed = false;
  const b = breakdown([lost]);
  assert.equal(b.nCalls, 2);
  assert.equal(b.missing, 1);
  for (const key of ['input', 'read', 'write', 'output', 'tokens', 'spend', 'fullSpend', 'unit', 'fullUnit']) {
    assert.equal(b[key], null);
  }
  const files = await artifacts(data);
  const md = files.get('results.md');
  assert.match(md, /\| extraction \| Hook \| 22\/24 \|.*Unknown/);
  assert.match(md, /Round 1, Hook, en-1\. Resumed cold at code-en\./);
  assert.match(md, /Recorded calls alone used .*remain unknown/);
  assert.match(md, /\| Spanish \| Both \|.* → \$0.0002100 \| — \|.* → \$0.0002820 \| — \|/);
  assert.match(md, /\| French \| Both \|.* → Undefined \| — \|.* → Undefined \| — \|/);
  const csv = files.get(docs + 'attempts.csv');
  const failed = csv.split('\n').find(s => s.includes('unmetered'));
  assert.ok(failed.endsWith(',2,0,,,,,'));
});

test('the exporter rejects private fields before building public files', async () => {
  const data = practice();
  data.rows[0].calls[0].log = 'private practice';
  await assert.rejects(artifacts(data), /Invalid charge/);
});

test('a cache restart matches only at the same failed task and resumption point in both arms', () => {
  const data = practice();
  for (const r of data.rows.filter(r => r.agent === 'claude' && r.id === 'code-es' && r.round === 1)) {
    r.status = 'unmetered';
    r.passed = false;
  }
  const gaps = interruptions(data.rows);
  assert.equal(gaps.length, 2);
  assert.equal(pairedRestarts(gaps), true);
  assert.equal(pairedRestarts(gaps.slice(1)), false);
  for (const [key, value] of Object.entries({ arm: gaps[0].arm, round: 2, agent: 'codex', id: 'en-3', resumed: null })) {
    assert.equal(pairedRestarts([gaps[0], { ...gaps[1], [key]: value }]), false);
  }
  const subtotal = metered(data.rows);
  assert.equal(subtotal.missing, 2);
  assert.equal(subtotal.tokens, subtotal.measured * 128);
  assert.equal(subtotal.spend, subtotal.measured * 105 / 1e6);
  assert.equal(breakdown(data.rows).spend, null);
});

test('published row hook results, CSV, votes and browser data rebuild from the public evidence', async () => {
  const data = JSON.parse(await read('evidence.json'));
  const files = await artifacts(data);
  for (const [name, content] of files) assert.ok(content === await read(name), 'Stale ' + name);
  const [header, ...lines] = files.get(docs + 'attempts.csv').trimEnd().split('\n');
  assert.equal(lines.length, 144);
  for (const [i, line] of lines.entries()) {
    const values = line.split(',');
    assert.equal(values.length, header.split(',').length);
    const row = Object.fromEntries(header.split(',').map((key, j) => [key, values[j]]));
    const expected = data.rows[i];
    assert.equal(row.id, expected.id);
    assert.equal(row.review, data.reviews[i] ?? '');
    assert.equal(row.eligible, String(selected.includes(expected.id)));
    assert.equal(row.calls, String(expected.calls.length + Number(expected.status === 'unmetered')));
    assert.equal(row.tools, String(expected.tools.length));
  }
  for (const t of summarize(data.rows).filter(r => !r.round && !r.workload.includes('-'))) {
    const b = breakdown(data.rows.filter(r => r.agent === t.agent && r.arm === t.arm &&
      (r.workload === t.workload || t.workload === 'all')));
    for (const k of ['passed', 'attempts', 'nCalls', 'nTools', 'tokens', 'spend', 'fullSpend', 'unit', 'fullUnit']) {
      assert.equal(b[k], t[k], k);
    }
    assert.equal(b.matched === b.attempts, t.matched);
  }
});

test('the README shows the measured lookup and overall rows without pricing incomplete groups', async () => {
  const { rows } = JSON.parse(await read('evidence.json'));
  const totals = summarize(rows);
  const readme = await read('../../../README.md');
  for (const workload of ['extraction', 'all']) for (const agent of ['codex', 'claude']) {
    const label = (agent === 'codex' ? 'Codex' : 'Claude Code') + ' · ' +
      (workload === 'all' ? 'all tasks' : 'lookups');
    const [a, b] = totals.filter(r => !r.round && r.agent === agent && r.workload === workload);
    const pair = f => [a, b].map(f).join(' → ');
    const prefix = '| ' + label + ' | ' + pair(t => t.passed + '/' + t.attempts) + ' | ';
    const price = a.unit && b.unit ?
      pair(t => t.tokens.toLocaleString('en-US')) + ' | ' + pair(t => '$' + t.unit.toFixed(7)) +
        ' | ' + (100 * (1 - b.unit / a.unit)).toFixed(2) + '% lower' : 'Incomplete | Unknown | Inconclusive';
    assert.ok(readme.includes(prefix + price), label);
  }
});
