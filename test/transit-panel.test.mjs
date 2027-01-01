import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { artifacts } from '../eval/agent/transit/report.mjs';
import { screen } from '../eval/agent/transit/screen.mjs';
import { supplied, project, original, withRule, shared, handbook } from '../eval/agent/transit/layout.mjs';
import { rule } from '../eval/agent/workspace/client.mjs';
import { sha256 } from '../eval/run.mjs';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const load = file => JSON.parse(read('../eval/agent/transit/' + file + '.json'));
const measured = await screen();
const plan = load('plan');
const ids = ['extraction-es', 'extraction-fr', 'classification-es', 'writing-es'];
const fixture = load('sources');
const root = '../../../docs/scope/transit';
const digest = '37b0581096abce34ff26c72b371b335e623026f3fae0cf5e57af37fe65899675';

test('the frozen inputs retain 8 full requests and 4 exact entries, with one failed control', () => {
  assert.equal(sha256(read('../eval/agent/transit/sources.json')), digest);
  assert.deepEqual(measured, fixture.selection);
  assert.deepEqual(measured.items.filter(t => t.actual).map(t => t.id).sort(), ids.toSorted());
  assert.deepEqual(measured.checks.filter(t => t.actual).map(t => t.id), ['control-8']);
  assert.equal(measured.summary.controlsSafe, false);
  assert.equal(measured.summary.inference, true);
  const tasks = [...load('requests'), ...load('repairs')];
  for (const { id, request, company } of tasks) {
    assert.equal(supplied('baseline', request), original);
    assert.equal(supplied('scoped', request), withRule);
    const section = handbook.split(/(?=^## )/m).find(s => s.startsWith('## ' + company + '\n'));
    const expected = ids.includes(id) ? shared + section + '\n\n' + rule : withRule;
    assert.equal(supplied('optimized', request), expected, id);
    for (const agent of ['codex', 'claude']) {
      const codex = agent === 'codex', key = codex ? 'input' : 'messages';
      const user = (...chunks) => ({ role: 'user', content: chunks.map(text =>
        ({ type: codex ? 'input_text' : 'text', text })) });
      const packet = guide => ({ [key]: codex ? [user(guide), user(request)] : [user(guide, request)] });
      const originalPacket = packet(withRule);
      assert.deepEqual(project[agent](originalPacket, request), packet(expected));
      assert.deepEqual(originalPacket, packet(withRule));
    }
  }
});

// Use fresh synthetic counters, including a failed repair and no writing passes.
function simulation() {
  const rows = [], blocks = [];
  for (const agent of ['codex','claude']) for (const round of [1, 2]) {
    const schedule = (round === 1 ? plan.order : plan.order.toReversed()).map(id => ({ id }));
    for (const arm of ['baseline','scoped','optimized']) {
      blocks.push({ agent, arm, round, schedule });
      for (const [i, { id }] of schedule.entries()) {
        const [workload, language] = id.split('-');
        const edit = workload === 'code';
        const passed = workload !== 'writing' && !(edit && i === 0);
        const tools = edit ? ['write_file', 'check'].map(tool => ({ tool, ok: true })) : [];
        rows.push({ agent, arm, round, workload, language, id, matched: true, active: arm !== 'baseline',
          status: 'complete', failure: null, edited: edit, working: edit && passed, verified: edit,
          references: 0, passed, tools, calls: Array.from({ length: edit ? 3 : 1 }, () =>
            ({ input: 18, cacheRead: i ? 10 : 0, cacheWrite: 4, output: 8, extraCost: 0 })) });
      }
    }
  }
  const reviews = rows.map(r => r.workload === 'writing' ? { en:'W01', es:'W02', fr:'W03' }[r.language] : null);
  const ballots = Array.from({ length: 3 }, () => ({ W01:'0111', W02:'1101', W03:'0000' }));
  return { study: { plan, blocks, planHash: digest }, evidence: { planHash: digest, rows, reviews, ballots } };
}

test('export separates activated rules and shortened references and accounts for all failures', async () => {
  const { study, evidence } = simulation();
  const files = await artifacts(evidence, study);
  const csv = files.get(root + '.csv').trimEnd();
  const [header, ...rows] = csv.split('\n').map(line => line.split(','));
  const field = (row, key) => row[header.indexOf(key)];
  assert.equal(rows.length, 144);
  assert.equal(rows.filter(row => field(row, 'shortened') === '1').length, 16);
  assert.equal(rows.filter(row => field(row, 'active') === 'true').length, 96);
  for (const row of rows) {
    assert.equal(row.length, header.length);
    const chosen = field(row, 'arm') === 'optimized' && ids.includes(field(row, 'id'));
    assert.equal(field(row, 'shortened'), chosen ? '1' : '0');
    const n = Number(field(row, 'calls')), cache = Number(field(row, 'cacheRead'));
    assert.equal(Number(field(row, 'tokens')), 30 * n + cache);
    assert.equal(Number(field(row, 'spend')), (55 * n + cache / 10) / 1e6);
    assert.equal(Number(field(row, 'fullSpend')), (55 * n + cache) / 1e6);
  }
  const md = files.get('results.md');
  assert.match(md, /144 sessions issued 216 calls/);
  assert.match(md, /writing · Both · Selection \| 0\/6 .+Undefined/);
  assert.match(md, /Full after shortened/);
  assert.match(md, /16 of the 48 Selection openings/);
  evidence.rows[0].answer = 'Private';
  await assert.rejects(artifacts(evidence, study));
});

test('transport comparison loads its own evidence and exposes both cache prices offline', () => {
  const html = read('../docs/scope/transit.html');
  assert.match(html, /data-study="transit"/);
  assert.ok(html.includes("connect-src 'none'"));
  assert.ok(html.includes('href="transit.csv" download'));
  assert.deepEqual([...html.matchAll(/data-key="(\w+)"/g)].map(m => m[1]),
    ['unit', 'passed', 'tokens', 'spend', 'nCalls', 'nTools']);
  assert.deepEqual([...html.matchAll(/data-group="(\w+)"/g)].map(m => m[1]), ['short','after','stable','cold']);
  const js = read('../docs/scope/transit.mjs');
  for (const [, id] of js.matchAll(/el\('([^']+)'\)/g)) assert.ok(html.includes('id="' + id + '"'), id);
  assert.doesNotMatch(js, /fetch\(|innerHTML|XMLHttpRequest|localStorage/);
});
