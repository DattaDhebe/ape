import test from 'node:test';
import assert from 'node:assert/strict';
import { readText } from '../eval/run.mjs';
import { setup } from '../eval/agent/repair-usage/run.mjs';
import { fromLedger, verify, report, reproduced } from '../eval/agent/repair-usage/report.mjs';
import { allowance } from '../eval/agent/repair-usage/measure.mjs';

const study = await setup();
function fixture() {
  const records = [{ version: study.version }];
  for (const block of study.schedule) {
    records.push({ started: block });
    const missing = block.cap === 512 ? 'tool-json' : null;
    const calls = [];
    for (const turn of [1, 2, 3, 4, 5]) {
      records.push({ dispatch: turn, budget: allowance(turn, block.cap) });
      if (turn === 3 && missing) {
        records.push({ missing });
        break;
      }
      const charge = { input: 30, cacheRead: 15, cacheWrite: 0, output: turn === 3 ? 513 : 47, extraCost: 0 };
      calls.push(charge);
      records.push({ charge });
    }
    const tools = (missing ? ['list_files', 'read_file'] : ['list_files', 'read_file', 'write_file', 'check'])
      .map(tool => ({ tool, ok: true }));
    records.push({ row: { first: 'a'.repeat(64), status: missing ? 'unmetered' : 'complete',
      missing, calls, working: !missing, verified: !missing, passed: !missing, tools } });
  }
  return [...records, { complete: study.version }];
}

test('repair diagnostics reverse order, reconcile every charge and strip opening digests', () => {
  const evidence = fromLedger(study, fixture());
  assert.equal(evidence.rows.length, 16);
  const order = rows => rows.map(({ agent, id, cap }) => [agent, id, cap]);
  assert.deepEqual(order(evidence.rows.slice(0, 8)), order(evidence.rows.slice(8).reverse()));
  assert.ok(!JSON.stringify(evidence).includes('a'.repeat(64)));
  const output = report(study, evidence);
  assert.match(output, /64 calls\. 56 had final counters/);
  assert.ok(!output.includes('a'.repeat(64)));
  assert.ok(output.includes('tool-json on call 3'));
  assert.ok(output.includes('Unknown'));
});

test('a higher allowance alone cannot explain a failure', () => {
  const [a, b] = fromLedger(study, fixture()).rows;
  assert.equal(reproduced(a, b), true);
  for (const change of [{ matched: false }, { round: 2 }, { agent: 'codex' }, { id: 'code-en' }, { tools: [] }]) {
    assert.equal(reproduced(a, { ...b, ...change }), false);
  }
  for (const n of [0, 512, 2048]) {
    const r = structuredClone(b);
    r.calls[2].output = n;
    assert.equal(reproduced(a, r), false);
  }
  assert.equal(reproduced({ ...a, missing: 'timeout' }, b), false);
  assert.equal(reproduced({ ...a, calls: [] }, b), false);
});

test('the private ledger cannot silently skip a dispatch or replace a call', () => {
  for (const change of [
    r => { r.pop(); },
    r => { r[2].budget = 2048; },
    r => { r[2].dispatch = 2; },
    r => { r[3].charge = { ...r[3].charge, output: 10 }; },
    r => { r.find(t => t.missing).missing = 'http'; },
    r => { r.push(r.at(-1)); },
  ]) {
    const records = fixture();
    change(records);
    assert.throws(() => fromLedger(study, records));
  }
  const records = fixture();
  records.find(r => r.row).row.first = 'b'.repeat(64);
  const rows = fromLedger(study, records).rows;
  assert.equal(rows.filter(r => !r.matched).length, 2);
});

test('public diagnostic records reject extra fields, invalid counters and unearned repair passes', () => {
  for (const change of [
    r => { r[0].text = 'private'; }, r => { r[1].tools[0].args = 'private'; },
    r => { r[0].missing = 'arbitrary'; }, r => { r[0].passed = true; },
    r => { r.reverse(); }, r => { r[0].calls[0].output = 512; },
    r => { r[1].calls[2].extraCost = -1; }, r => { r[1].tools.reverse(); },
    r => { r[1].matched = false; }, r => { r[1].calls[0].input = -1; },
  ]) {
    const data = fromLedger(study, fixture());
    change(data.rows);
    assert.throws(() => verify(study, data));
  }
});

test('published repair evidence matches the frozen schedule and regenerates the tables', async () => {
  const read = file => readText(new URL('../eval/agent/repair-usage/' + file, import.meta.url));
  const data = JSON.parse(await read('evidence.json'));
  assert.equal(report(study, data), await read('results.md'));
});
