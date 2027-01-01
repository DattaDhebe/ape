import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { protocol } from '../eval/agent/hook-delivery/run.mjs';
import { grade } from '../eval/agent/hook-delivery/review.mjs';
import { artifacts } from '../eval/agent/hook-delivery/report.mjs';
import { screen } from '../eval/agent/row-hook/run.mjs';

const study = await protocol();
const { selected } = screen(study);
const docs = '../../../docs/row-hook/delivery.';
const call = () => ({ input: 72, cacheRead: 40, cacheWrite: 8, output: 4, extraCost: 0 });

// Independent check from the downloadable CSV. Keep the extra Codex arm out
// of the installed totals and charge even the tasks that did not pass.
test('the native README table agrees with the downloadable trial ledger', async () => {
  const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
  const md = (await read('README.md')).split('### Can one public field improve a lookup?')[1].split('<details>')[0];
  const [header, ...lines] = (await read('docs/row-hook/delivery.csv')).trimEnd().split(/\r?\n/);
  const names = header.split(',');
  const rows = lines.map(s => Object.fromEntries(s.split(',').map((v, i) => [names[i], v])));
  assert.equal(rows.length, 180);
  assert.equal(new Set(rows.map(r => [r.agent, r.round, r.arm, r.id].join('/'))).size, 180);
  assert.equal(rows.reduce((n, r) => n + Number(r.calls), 0), 372);
  assert.ok(rows.every(r => r.matched === 'true' && r.input !== '' && r.failure === ''));
  for (const agent of ['codex', 'claude']) for (const workload of ['all tasks', 'lookups']) {
    const results = ['baseline', 'optimized'].map(arm => {
      const selected = rows.filter(r => r.agent === agent && r.arm === arm &&
        (workload === 'all tasks' || r.workload === 'extraction'));
      const sum = key => selected.reduce((n, r) => n + Number(r[key]), 0);
      const count = selected.filter(r => r.passed === 'true').length;
      // Sum integral rates in cents per million before converting to USD.
      const cost = (sum('input') * 100 + sum('cacheRead') * 10 + sum('cacheWrite') * 125 + sum('output') * 400) /
        1e8 + sum('extraCost');
      return { correct: count + '/' + selected.length, unit: cost / count, cost,
        tokens: sum('input') + sum('output') + sum('cacheRead') + sum('cacheWrite') };
    });
    const pair = f => results.map(f).join(' → ');
    const less = key => (100 * (1 - results[1][key] / results[0][key])).toFixed(2) + '%';
    const title = (agent === 'claude' ? 'Claude Code' : 'Codex') + ' · ' + workload;
    const expected = [title, pair(r => r.correct), pair(r => r.tokens.toLocaleString('en-US')),
      pair(r => '$' + r.unit.toFixed(7)), less('unit') + ' lower'].join(' | ');
    assert.ok(md.includes('| ' + expected + ' |'), expected);
    if (workload === 'all tasks') assert.ok(md.includes(less('cost')));
  }
});

function example() {
  const trials = study.blocks.flatMap(({ agent, round, arm, schedule }) => schedule.map(t => {
    const edit = t.workload === 'code';
    return {
      agent, round, arm, id: t.id, workload: t.workload, language: t.language, matched: true,
      status: 'complete', failure: null, active: arm !== 'baseline' && selected.includes(t.id),
      edited: edit, working: edit, verified: edit,
      tools: edit ? ['write_file', 'check'].map(tool => ({ tool, ok: true })) : [],
      calls: Array.from({ length: edit ? 3 : 1 }, call),
      answer: edit ? 'private repair' : t.workload === 'writing' ? 'private reply' : t.expected,
    };
  }));
  return grade(study, trials, ['1111', '1101', '1110'].map(v => ({ W01: v, W02: v })));
}

test('each attempt appears once in the delivery CSV, browser payload and accounting totals', async () => {
  const data = example();
  const files = await artifacts(data);
  assert.equal(files.size, 4);
  assert.deepEqual(JSON.parse(files.get('evidence.json')), data);
  const page = { rows: data.rows, selected: ['en-1', 'en-3', 'fr-1'], controls: 72 };
  assert.equal(files.get(docs + 'mjs'), 'export default ' + JSON.stringify(page) + ';\n');
  for (const text of files.values()) assert.doesNotMatch(text, /private reply|private repair|"answer"|"request"|"opening"/);
  const [header, ...lines] = files.get(docs + 'csv').trimEnd().split('\n');
  assert.equal(lines.length, 180);
  const fields = header.split(',');
  const seen = new Set();
  for (const [i, line] of lines.entries()) {
    const values = line.split(',');
    assert.equal(values.length, fields.length);
    const row = Object.fromEntries(fields.map((k, j) => [k, values[j]]));
    const expected = data.rows[i];
    for (const k of ['id', 'agent', 'arm', 'round', 'passed', 'active']) assert.equal(row[k], String(expected[k]));
    seen.add([row.agent, row.arm, row.round, row.id].join('/'));
    assert.equal(row.review, data.reviews[i] ?? '');
    assert.equal(+row.input, 72 * expected.calls.length);
    assert.equal(+row.tools, expected.tools.length);
  }
  assert.equal(seen.size, 180);
  const md = files.get('results.md');
  assert.match(md, /180 sessions issued 220 model calls/);
  assert.equal(md.split('36/36 | 0 | 44 | 8 | 5,456 | $0.0044880 | $0.0060720 | 0 |').length - 1, 5);
  assert.ok(md.includes('English 2/4, Spanish 0/4, French 1/4'));
  assert.ok(md.includes('| Codex · Adapter | extraction | 1 | 12/12 | 12 | 0 | 1,488 | $0.0012240 | $0.0016560 |'));
  assert.equal(md.match(/\| Descriptive \|/g).length, 9);
});

test('different adapter results preserve the installed comparison and identify each lost task', async () => {
  const data = example();
  const lost = data.rows.find(r => r.arm === 'adapter' && r.id === 'en-1');
  lost.passed = false;
  lost.calls.push(call());
  const md = (await artifacts(data)).get('results.md');
  const [native, adapter] = md.split('## Codex · Adapter');
  assert.doesNotMatch(native, /Lost first passes/);
  assert.ok(native.includes('| extraction | Both | 24/24 → 24/24 | 0 / 0 |'));
  assert.ok(adapter.includes('Lost first passes in R1 en-1.'));
  assert.ok(adapter.includes('| extraction | 1 | 12/12 → 11/12 | 1 / 0 |'));
  assert.ok(adapter.includes('| extraction | Both | 24/24 → 23/24 | 1 / 0 |'));
  assert.ok(adapter.includes('| extraction | 2 | 12/12 → 12/12 | 0 / 0 |'));
  assert.ok(adapter.includes('| Codex · Adapter | extraction | Both | 23/24 | 25 | 0 | 3,100 | $0.0025500 | $0.0034500 |'));
});

test('missing usage invalidates its arm and suppresses conclusions for differing restart positions', async () => {
  const data = example();
  const lost = data.rows.find(r => r.arm === 'adapter' && r.id === 'code-es');
  Object.assign(lost, { status: 'unmetered', failure: 'tool-json', passed: false });
  const files = await artifacts(data);
  const md = files.get('results.md');
  assert.ok(md.includes('Codex · Adapter · R1 code-es · tool-json on call 4. Resumed cold at en-4.'));
  assert.ok(md.includes('| Codex · Adapter | 35/36 | 1 | 45 | 8 | Unknown | Unknown | Unknown | 1 |'));
  assert.ok(md.includes('| Codex · Adapter | 44 | 5,456 | $0.0044880 | $0.0060720 |'));
  assert.ok(md.includes('Restart positions differed.'));
  const [native, adapter] = md.split('## Codex · Adapter');
  assert.doesNotMatch(native, /Restart positions differed/);
  assert.ok(adapter.includes('| code | 1 | 2/2 → 1/2 | 1 / 0 | $0.0003060 → Unknown | — | $0.0004140 → Unknown | — | Inconclusive |'));
  assert.ok(adapter.includes('| extraction | 1 | 12/12 → 12/12 | 0 / 0 | $0.0001020 → $0.0001020 | 0.00% | $0.0001380 → $0.0001380 | 0.00% | Inconclusive |'));
  const row = files.get(docs + 'csv').split('\n').find(line => line.includes('unmetered'));
  assert.ok(row.includes('unmetered,tool-json,'));
  assert.ok(row.endsWith(',4,2,,,,,'));
});

test('zero passes, mismatched openings and unexpected private fields cannot yield a savings claim', async () => {
  const data = example();
  for (const r of data.rows) {
    if (r.agent === 'claude' && r.arm === 'optimized' && r.workload === 'classification') r.passed = false;
    if (r.id === 'en-2') r.matched = false;
  }
  const md = (await artifacts(data)).get('results.md');
  assert.ok(md.includes('| classification | Both | 4/4 → 0/4 | 4 / 0 | $0.0001020 → Undefined | — | $0.0001380 → Undefined | — | Inconclusive |'));
  assert.ok(md.includes('| extraction | Both | 24/24 → 24/24 | 0 / 0 | $0.0001020 → $0.0001020 | — | $0.0001380 → $0.0001380 | — | Inconclusive |'));
  data.rows[0].calls[0].text = 'private reply';
  await assert.rejects(artifacts(data), /Invalid charge/);
});

test('published delivery files rebuild byte for byte from the public counters and votes', async () => {
  const read = name => readFile(new URL('../eval/agent/hook-delivery/' + name, import.meta.url));
  const data = JSON.parse(await read('evidence.json'));
  for (const [name, text] of await artifacts(data)) {
    assert.ok((await read(name)).equals(Buffer.from(text)), 'Stale ' + name);
  }
});
