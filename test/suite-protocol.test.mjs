import assert from 'node:assert/strict';
import test from 'node:test';
import { sha256 } from '../eval/run.mjs';
import { blind } from '../eval/agent/report.mjs';
import { protocol } from '../eval/agent/suite/run.mjs';
import { receipts } from '../eval/agent/suite/receipt.mjs';
import { record, verifiedFix, verify } from '../eval/agent/suite/report.mjs';

const study = await protocol();
const report = (ok, passes, received = true) => ({ tool: 'check', ok, bytes: 177, passes, received });
const write = { tool: 'write_file', ok: true, bytes: 6 };
const usage = { input: 500, cacheRead: 25, output: 10, cacheWrite: 0, extraCost: 0 };

test('each setup uses the same tasks, matching cache order and opposite starting positions', () => {
  assert.equal(study.blocks.length, 8);
  assert.equal(study.items.length, 18);
  for (const agent of ['codex', 'claude']) {
    const [a, b, c, d] = study.blocks.filter(block => block.agent === agent);
    assert.deepEqual(a.schedule, b.schedule);
    assert.deepEqual(a.schedule, [...c.schedule].reverse());
    assert.deepEqual(c.schedule, d.schedule);
    assert.deepEqual([a.arm, b.arm], [d.arm, c.arm]);
    assert.notEqual(a.arm, b.arm);
    assert.equal(new Set(a.schedule.map(t => t.id)).size, 18);
  }
});

test('only matching check responses count once despite repeated context and quoted logs', () => {
  const action = { tool: 'check', ok: false, bytes: 5, passes: 6, digest: sha256('error') };
  for (const agent of ['codex', 'claude']) {
    const logs = receipts(agent);
    const body = {
      input: [{ role: 'user', content: 'error' },
        { type: 'function_call', call_id: 'read', name: 'mcp__repo__read_file' },
        { type: 'function_call_output', call_id: 'read', output: 'error' },
        { type: 'function_call', name: 'mcp__repo__check', call_id: 'run' },
        { type: 'function_call_output', call_id: 'missing', output: 'error' }],
      messages: [{ role: 'assistant', content: [{ type: 'tool_use', name: 'mcp__repo__check', id: 'run' }] },
        { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'missing', content: 'error' }] }],
    };
    logs.observe(body);
    assert.equal(logs.mark([action])[0].received, false);
    body.input.push({ type: 'function_call_output', call_id: 'run', output: 'Wall time: 2 seconds\nOutput:\nerror' });
    body.messages.push({ role: 'user', content: [{ type: 'tool_result', tool_use_id: 'run', is_error: true,
      content: [{ type: 'text', text: 'error' }] }] });
    logs.observe(body);
    logs.observe(body);
    assert.equal(logs.mark([action])[0].received, true);
    const received = logs.mark([action, action]);
    assert.deepEqual(received.map(r => r.received), [false, false]);
    assert.ok(!('digest' in received[0]));
    body.input.push(body.input[3]);
    body.messages.push(body.messages[0]);
    assert.throws(() => logs.observe(body), /Ambiguous/);
  }
});

test('a working repair must show every requested test run at the right time', () => {
  const check = (...tools) => verifiedFix({ id: 'suite-code-01', executable: true, tools });
  const fail = report(false, 7);
  const pass = report(true, 8);
  assert.equal(check(fail, write, pass), true);
  for (const seq of [[write, pass], [write, fail, pass], [fail, write, pass, write], [fail, write],
    [report(false, 7, false), write, pass], [fail, write, report(true, 8, false)]]) {
    assert.equal(check(...seq), false);
  }
});

test('failed tests are valid sources, with no credit for guesses or unrelated reads', async () => {
  const items = new Map(study.items.map(item => [item.id, item]));
  const runs = study.blocks.map(({ schedule }) => ({ trials: schedule.map(({ id }) => {
    const t = items.get(id);
    const tests = t.report === 'focus' ? 6 : 55;
    const tools = t.file || t.inline ? [] : [report(t.report !== 'mixed', tests)];
    const answer = t.file ? '' : t.workload === 'extraction' ? JSON.stringify(t.expected) : t.expected ?? 'text';
    return { id, status: 'complete', calls: [usage, usage], answer, tools };
  }) }));
  const panel = blind(study.items, runs).map(t => ({ ...t, checks: '1111', votes: ['1111', '1111', '1111'] }));
  const data = await record(study, runs, panel);
  const output = verify(study, data);
  const { extraction, code } = output.results.observed.codex;
  assert.equal(extraction.baseline.first, 8);
  assert.equal(extraction.baseline.delivered, 6);
  assert.equal(extraction.baseline.failed, 2);
  assert.equal(code.savings, null);
  assert.equal(code.meetsTarget, false);
  assert.equal(code.inconclusive, true);
  assert.equal(extraction.savings, 0);
  assert.equal(extraction.meetsTarget, false);
  const t = data.blocks[0].trials.find(t => t.id === 'suite-extraction-02');
  t.tools[0].received = false;
  t.tools.push({ tool: 'read_file', bytes: 10, ok: true });
  assert.throws(() => verify(study, data));
  t.pass = false;
  assert.equal(verify(study, data).results.observed.codex.extraction.baseline.first, 7);
  t.tools[0].passes++;
  assert.throws(() => verify(study, data), /Invalid test results/);
});
