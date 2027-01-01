import assert from 'node:assert/strict';
import test from 'node:test';
import { readText, sha256 } from '../eval/run.mjs';
import { handbook, original, pin, setup, shared, supplied } from '../eval/agent/clubs/layout.mjs';
import { artifacts } from '../eval/agent/clubs/report.mjs';
import { screen } from '../eval/agent/clubs/screen.mjs';

const read = file => readText(new URL('../eval/agent/clubs/' + file + '.json', import.meta.url));
const plan = JSON.parse(await read('plan'));
const manifest = await read('sources');
const planHash = '6ed569022a5760d51b1ba7ac7fe208ad885bf6e4a389afa9a7b213141d372e73';
const selection = await screen();
const selected = ['en-3', 'es-2', 'es-4', 'fr-2', 'fr-3', 'fr-4'].map(key => 'extraction-' + key);
const csv = '../../../docs/scope/clubs.csv';

test('the frozen screen keeps 15 tasks intact and records the failed French control', () => {
  assert.equal(sha256(manifest), planHash);
  assert.deepEqual(selection, JSON.parse(manifest).selection);
  const { items, checks, summary } = selection;
  assert.deepEqual(items.filter(r => r.actual).map(r => r.id).sort(), selected);
  assert.deepEqual(summary.tasks, { correct: 6, unchanged: 15, wrong: 0 });
  assert.deepEqual(checks.filter(r => r.actual).map(r => [r.id, r.language]), [['control-30', 'fr']]);
  assert.deepEqual(summary.controls, { correct: 0, unchanged: 35, wrong: 1 });
  assert.equal(summary.inference, true);
  assert.equal(summary.controlsSafe, false);
});

test('both clients preserve every instruction and request around the exact approved entry', async () => {
  const tasks = [...JSON.parse(await read('requests')), ...JSON.parse(await read('repairs'))];
  const entries = handbook.split(/(?=^## )/m);
  for (const agent of ['codex', 'claude']) {
    const adapter = setup(agent, pin);
    const codex = agent === 'codex';
    const user = (...chunks) => ({ role: 'user', content: chunks.map(text =>
      ({ type: codex ? 'input_text' : 'text', text })) });
    for (const { id, request, club } of tasks) {
      const entry = entries.find(s => s.startsWith('## ' + club + '\n'));
      assert.ok(entry);
      const expected = selected.includes(id) ? shared + entry : original;
      const packet = guide => codex ? { input: [user(guide), user(request)] } : { messages: [user(guide, request)] };
      const input = packet(original);
      assert.equal(supplied('baseline', request), original);
      assert.equal(supplied('optimized', request), expected);
      assert.deepEqual(adapter.inspect(input, request, original), packet(expected), id);
      assert.deepEqual(input, packet(original));
    }
  }
});

// Synthetic charges. Fail the first repair and all writing, even after paying
// for their calls. Change fresh input only for a dispatched short lookup.
function simulation() {
  const rows = [], blocks = [];
  for (const agent of ['codex', 'claude']) for (const round of [1, 2]) {
    const schedule = (round === 1 ? plan.order : plan.order.toReversed()).map(id => ({ id }));
    for (const arm of ['baseline', 'optimized']) {
      blocks.push({ agent, round, arm, schedule });
      for (const [i, { id }] of schedule.entries()) {
        const [workload, language] = id.split('-');
        const active = arm === 'optimized' && selected.includes(id);
        const edited = workload === 'code';
        const passed = workload !== 'writing' && !(edited && i === 0);
        const tools = edited ? ['write_file', 'check'].map(tool => ({ tool, ok: true })) : [];
        const calls = Array.from({ length: edited ? 3 : 1 }, () => ({
          input: active ? 8 : 18, cacheRead: i ? 10 : 0, cacheWrite: 4, output: 8, extraCost: 0,
        }));
        rows.push({ agent, round, arm, id, workload, language, active, passed, tools, calls,
          matched: true, status: 'complete', failure: null, edited, working: edited && passed,
          verified: edited, references: 0 });
      }
    }
  }
  const reviews = rows.map(r => r.workload === 'writing' ? { en: 'W01', es: 'W02', fr: 'W03' }[r.language] : null);
  const ballots = Array.from({ length: 3 }, () => ({ W01: '0111', W02: '1101', W03: '0000' }));
  return { study: { plan, planHash, blocks, selection }, evidence: { planHash, rows, reviews, ballots } };
}

test('the club report charges failures and full fallbacks at both cache prices', async () => {
  const { study, evidence } = simulation();
  const files = await artifacts(evidence, study);
  const [header, ...rows] = files.get(csv).trimEnd().split('\n').map(line => line.split(','));
  const field = (row, key) => row[header.indexOf(key)];
  assert.equal(rows.length, 168);
  assert.equal(rows.filter(r => field(r, 'active') === 'true').length, 24);
  for (const row of rows) {
    assert.equal(row.length, header.length);
    const active = field(row, 'arm') === 'optimized' && selected.includes(field(row, 'id'));
    assert.equal(field(row, 'active'), String(active));
    const n = Number(field(row, 'calls')), cache = Number(field(row, 'cacheRead'));
    const input = active ? 8 : 18;
    assert.equal(Number(field(row, 'tokens')), (input + 12) * n + cache);
    assert.equal(Number(field(row, 'spend')), ((input + 37) * n + cache / 10) / 1e6);
    assert.equal(Number(field(row, 'fullSpend')), ((input + 37) * n + cache) / 1e6);
  }
  const md = files.get('results.md');
  assert.match(md, /168 sessions issued 216 calls/);
  assert.match(md, /writing · Both · Lookup filter \| 0\/6 .+Undefined/);
  assert.match(md, /writing \| Both \| 0\/6 → 0\/6 \| 0 \| 0 \| — \| — \| Inconclusive/);
  assert.match(md, /Codex \| Both \| Full after shortened \| 9 \| 0 \| 162 → 162 \| 90 → 90/);
  // Round one opens with a three-call repair, round two with a one-call lookup.
  for (const client of ['Codex', 'Claude Code']) {
    assert.ok(md.includes(client + ' · Original | 35/42 | 0 | 54 | 12 | 2,120 | $0.00302000 | $0.00347000 | $0.00008629'));
    assert.ok(md.includes(client + ' · Lookup filter | 35/42 | 12 | 54 | 12 | 2,000 | $0.00290000 | $0.00335000 | $0.00008286'));
  }
});

test('missing usage keeps prior charges and withholds savings after a one-sided restart', async () => {
  const { study, evidence } = simulation();
  Object.assign(evidence.rows[0], { status: 'unmetered', failure: 'timeout' });
  const files = await artifacts(evidence, study);
  const [header, row] = files.get(csv).split('\n').slice(0, 2).map(line => line.split(','));
  const fields = Object.fromEntries(header.map((key, i) => [key, row[i]]));
  assert.equal(fields.calls, '4');
  assert.equal(fields.measuredCalls, '3');
  assert.equal(fields.missingCalls, '1');
  assert.equal(fields.measuredSpend, '0.00016500');
  assert.equal(fields.spend, '');
  assert.equal(fields.fullSpend, '');
  const md = files.get('results.md');
  assert.match(md, /Codex · Original · R1 code-en · timeout on call 4. Resumed cold at extraction-es-1/);
  assert.match(md, /extraction \| 1 \| 12\/12 → 12\/12 \| 0 \| 0 \| — \| — \| Inconclusive/);
});

test('the club export refuses private fields, mismatched activation and incomplete panels', async () => {
  for (const change of [
    rows => { rows[0].answer = 'private'; },
    rows => { rows[0].calls[0].prompt = 'private'; },
    rows => { rows.find(r => r.active).active = false; },
    rows => rows.pop(),
  ]) {
    const { study, evidence } = simulation();
    change(evidence.rows);
    await assert.rejects(artifacts(evidence, study));
  }
});
