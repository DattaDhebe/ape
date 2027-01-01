import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { artifacts } from '../eval/agent/library/report.mjs';

const plan = JSON.parse(await readFile(new URL('../eval/agent/library/plan.json', import.meta.url), 'utf8'));
const docs = '../../../docs/scope/library';
const planHash = '0'.repeat(64);
const input = { baseline: 72, scoped: 50, optimized: 21 };
const ids = { en: 'W01', es: 'W02', fr: 'W03' };

// Use only the public IDs and a synthetic schedule. No collections, task files or private replies.
function fixture() {
  const blocks = [], rows = [];
  const first = ['codex', 'claude'].flatMap(agent => (agent === 'codex' ?
    Object.keys(input) : Object.keys(input).reverse()).map(arm => ({ agent, arm })));
  for (const round of [1, 2]) for (const { agent, arm } of round === 1 ? first : first.toReversed()) {
    const schedule = (round === 1 ? plan.order : plan.order.toReversed()).map(id => ({ id }));
    blocks.push({ agent, round, arm, schedule });
    for (const { id } of schedule) {
      const [workload, language] = id.split('-');
      const edit = workload === 'code', active = arm !== 'baseline';
      const tools = active ? ['read_file'] : [];
      if (edit) tools.push('write_file', 'check');
      rows.push({
        id, workload, language, agent, round, arm, matched: true, active, passed: true,
        status: 'complete', failure: null, edited: edit, working: edit, verified: edit,
        tools: tools.map(tool => ({ tool, ok: true })), references: Number(active),
        calls: Array.from({ length: edit ? 4 : 2 }, () =>
          ({ input: input[arm], cacheRead: 40, cacheWrite: 8, output: 4, extraCost: 0 })),
      });
    }
  }
  const reviews = rows.map(r => r.workload === 'writing' ? ids[r.language] : null);
  const ballots = ['1111', '1111', '1101'].map(v => ({ W01: v, W02: v, W03: v }));
  return { study: { plan, planHash, blocks }, data: { planHash, rows, reviews, ballots } };
}

function ledger(files) {
  const [header, ...lines] = files.get(docs + '.csv').trimEnd().split('\n');
  const fields = header.split(',');
  return lines.map(line => {
    const values = line.split(',');
    assert.equal(values.length, fields.length);
    return Object.fromEntries(fields.map((k, i) => [k, values[i]]));
  });
}

test('four reproducible public artifacts retain every trial and only the browser rows', async () => {
  const { study, data } = fixture();
  const files = await artifacts(data, study);
  assert.deepEqual([...files.keys()], ['evidence.json', 'results.md', docs + '.csv', docs + '-data.mjs']);
  const evidence = JSON.parse(files.get('evidence.json'));
  assert.deepEqual(evidence, data);
  assert.deepEqual(await artifacts(evidence, study), files);
  assert.equal(files.get(docs + '-data.mjs'), 'export default ' + JSON.stringify({ rows: data.rows }) + ';\n');
  for (const text of files.values()) assert.doesNotMatch(text, /"answer"|"request"|"opening"|"path"|\.agent-local/);
  const csv = ledger(files);
  assert.equal(csv.length, 144);
  assert.equal(new Set(csv.map(r => [r.agent, r.arm, r.round, r.id].join('/'))).size, 144);
  for (const [i, row] of csv.entries()) {
    const trial = data.rows[i];
    for (const key of ['id', 'arm', 'agent', 'round', 'status', 'passed', 'matched', 'references']) {
      assert.equal(row[key], String(trial[key]));
    }
    assert.equal(row.review, data.reviews[i] ?? '');
    assert.equal(+row.calls, trial.calls.length);
    assert.equal(+row.tools, trial.tools.length);
    assert.equal(+row.input, input[row.arm] * +row.calls);
    assert.equal(+row.cacheRead, 40 * +row.calls);
    assert.equal(+row.cacheWrite, 8 * +row.calls);
    assert.equal(+row.output, 4 * +row.calls);
    assert.equal(+row.tokens, (input[row.arm] + 52) * +row.calls);
    assert.equal(+row.spend, (input[row.arm] + 30) * +row.calls / 1e6);
    assert.equal(+row.fullSpend, (input[row.arm] + 66) * +row.calls / 1e6);
  }
  const starts = Object.fromEntries(csv.map(r => [r.id, r.start]));
  assert.deepEqual(starts, {
    'code-en': 'local', 'code-es': 'root', 'code-fr': 'cross',
    'extraction-en': 'root', 'extraction-es': 'local', 'extraction-fr': 'cross',
    'classification-en': 'cross', 'classification-es': 'local', 'classification-fr': 'root',
    'writing-en': 'local', 'writing-es': 'cross', 'writing-fr': 'root',
  });
});

test('both clients have pooled and round tables, each pair and descriptive slices at both prices', async () => {
  const { data, study } = fixture();
  const md = (await artifacts(data, study)).get('results.md');
  assert.match(md, /144 sessions issued 360 calls/);
  assert.match(md, /Overview met the target in both clients/);
  assert.ok(md.includes('| Codex · Baseline | 24/24 | 60 | 12 | 0 | 7,440 | $0.00612000 | $0.00828000 | $0.00025500 | $0.00034500 | 0 |'));
  assert.ok(md.includes('| Claude Code · Overview | 24/24 | 60 | 36 | 24 | 4,380 | $0.00306000 | $0.00522000 | $0.00012750 | $0.00021750 | 0 |'));
  assert.ok(md.includes('| code · R1 · Baseline | 3/3 | 12 | 6 | 0 | 1,488 |'));
  assert.ok(md.includes('| extraction · Both · Scoped | 6/6 | 12 | 6 | 6 | 1,224 |'));
  assert.ok(md.includes('| English · Overview | 8/8 | 20 | 12 | 8 | 1,460 |'));
  assert.ok(md.includes('| Other folder · Baseline | 8/8 | 20 | 4 | 0 | 2,480 |'));
  for (const report of md.split(/\n## (?:Codex|Claude Code)\n/).slice(1)) {
    assert.ok(report.includes('| all | Both | 24/24 → 24/24 | 0 | 0 | 50.00% | 36.96% | Target |'));
    assert.ok(report.includes('| all | Both | 24/24 → 24/24 | 0 | 0 | 21.57% | 15.94% | Miss |'));
    assert.ok(report.includes('| all | Both | 24/24 → 24/24 | 0 | 0 | 36.25% | 25.00% | Inconclusive |'));
    assert.equal(report.match(/\| (?:code|extraction|classification|writing|all) \| (?:Both|1|2) \|/g).length, 45);
  }
});

test('unknown usage preserves prior charges and suppresses dependent comparisons only', async () => {
  const { data, study } = fixture();
  const lost = data.rows.find(r => r.arm === 'optimized' && r.id === 'code-en');
  Object.assign(lost, { status: 'unmetered', failure: 'timeout', passed: false });
  const files = await artifacts(data, study), md = files.get('results.md');
  assert.match(md, /Keep the defaults unchanged/);
  assert.ok(md.includes('| Codex · Overview | 23/24 | 61 | 36 | 24 | Unknown | Unknown | Unknown | Unknown | Unknown | 1 |'));
  assert.ok(md.includes('| Codex · Overview | 60 | 1 | 4,380 | $0.00306000 | $0.00522000 |'));
  assert.ok(md.includes('R1 code-en · timeout on call 5. Resumed cold at extraction-es.'));
  assert.equal(md.match(/Restart positions differed/g).length, 2);
  assert.ok(md.includes('| code | 1 | 3/3 → 2/3 | 0 | 1 | — | — | Inconclusive |'));
  assert.ok(md.includes('| extraction | 1 | 3/3 → 3/3 | 0 | 0 | — | — | Inconclusive |'));
  assert.ok(md.includes('| Claude Code | Both | 24/24 → 24/24 | 0 | 0 | 50.00% | 36.96% | Target |'));
  const row = ledger(files).find(r => r.status === 'unmetered');
  assert.equal(row.failure, 'timeout');
  assert.equal(row.calls, '5');
  assert.equal(row.measuredCalls, '4');
  assert.equal(row.missingCalls, '1');
  assert.equal(row.measuredTokens, '292');
  assert.equal(row.measuredSpend, '0.00020400');
  assert.equal(row.measuredFullSpend, '0.00034800');
  for (const key of ['tokens', 'spend', 'fullSpend']) assert.equal(row[key], '');
});

test('zero successes and mismatched openings withhold savings and lost passes stay visible', async () => {
  const { data, study } = fixture();
  for (const r of data.rows) {
    if (r.id === 'code-en' && r.agent === 'claude' && r.round === 2) r.matched = false;
    if (r.workload === 'extraction' && r.arm === 'optimized') r.passed = false;
    if (r.id === 'classification-es' && r.round === 1 && r.arm === 'baseline') r.passed = false;
    if (r.id === 'classification-fr' && r.round === 2 && r.arm === 'optimized') r.passed = false;
  }
  const md = (await artifacts(data, study)).get('results.md');
  assert.ok(md.includes('Unmatched openings for Claude Code R2 code-en.'));
  assert.ok(md.includes('| code | 2 | 3/3 → 3/3 | 0 | 0 | — | — | Inconclusive |'));
  assert.ok(md.includes('| extraction | Both | 6/6 → 0/6 | 0 | 6 | — | — | Inconclusive |'));
  assert.ok(md.includes('| Undefined | Undefined | 0 |'));
  assert.ok(md.includes('| classification | Both | 5/6 → 5/6 | 1 | 1 | 50.00% | 36.96% | Miss |'));
});

test('unexpected private values and invalid votes fail before export', async () => {
  for (const mutate of [
    d => { d.answer = 'private'; }, d => { d.rows[0].opening = 'private'; },
    d => { d.rows[0].calls[0].request = 'private'; }, d => { d.rows[0].tools[0].path = 'private'; },
    d => { d.ballots[0].W01 = 'private'; }, d => { d.reviews[3] = 'private'; },
    d => { d.rows.reverse(); }, d => { d.planHash = 'wrong'; },
  ]) {
    const { study, data } = fixture();
    mutate(data);
    await assert.rejects(artifacts(data, study));
  }
});
