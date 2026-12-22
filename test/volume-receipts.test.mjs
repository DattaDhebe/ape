import assert from 'node:assert/strict';
import test from 'node:test';
import { digest, clippedDigest, codexDigest, receipts } from '../eval/agent/volume/receipt.mjs';
import { initial } from '../eval/agent/volume/transport.mjs';
import { rule, guidance } from '../eval/agent/workspace/client.mjs';
import { protocol, source } from '../eval/agent/volume/run.mjs';
import { verifiedFix } from '../eval/agent/volume/report.mjs';

const study = await protocol();
const fail = '✖ failed case (time)\n';
const line = '✔ read another record with its original characters (time)\n';
const text = fail + line.repeat(260) + 'ℹ tests 261\nℹ pass 260\nℹ fail 1\n';
const entry = (raw = text) => ({ tool: 'check', ok: false, bytes: Buffer.byteLength(raw), passes: 260,
  digest: digest(raw), clippedDigest: clippedDigest(raw), codexClip: codexDigest(raw) });
const claude = raw => raw.trim().slice(0, 5000) + '\n\n... [' + (raw.trim().length - 10000) +
  ' characters truncated] ...\n\n' + raw.trim().slice(-5000);
const codex = raw => Buffer.from(raw).subarray(0, 5982).toString() +
  '…8 tokens truncated…' + Buffer.from(raw).subarray(-5982).toString();
function packet(agent, output, id = 'a', name = 'mcp__repo__check') {
  return agent === 'codex' ? { input: [
    { type: 'function_call', name, call_id: id },
    { type: 'function_call_output', call_id: id, output: 'Wall time: 2.310 seconds\nOutput:\n' + output },
  ] } : { messages: [
    { role: 'assistant', content: [{ type: 'tool_use', name, id }] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: [{ type: 'text', text: output }] }] },
  ] };
}

test('the two client projections must retain the actual failure and counts and the calling tool', () => {
  for (const [agent, project] of Object.entries({ codex, claude })) {
    for (const [output, accepted, clipped] of [
      [text, true, false], [project(text), true, true],
      [project(text).replace('fail 1', 'fail 0'), false, false],
      [project(text).replace('failed case', 'replacement'), false, false],
      [project(text).replace('truncated', '...'), false, false],
      [text.slice(5000), false, false], [claude(text) === project(text) ? codex(text) : claude(text), false, false],
    ]) {
      const tracker = receipts(agent);
      tracker.observe(packet(agent, output));
      tracker.observe(packet(agent, output));
      const [r] = tracker.mark([entry()]);
      assert.deepEqual(r, { tool: 'check', ok: false, passes: 260, bytes: Buffer.byteLength(text),
        received: accepted, clipped });
      assert.ok(tracker.mark([entry(), entry()]).every(t => !t.received && !t.clipped));
      const unrelated = receipts(agent);
      unrelated.observe(packet(agent, output, 'b', 'mcp__repo__read_file'));
      assert.equal(unrelated.mark([entry()])[0].received, false);
    }
    const tracker = receipts(agent);
    tracker.observe(packet(agent, project(text)));
    assert.throws(() => tracker.observe(packet(agent, text)), /changed/);
  }
});

test('missing diagnostics, errors or summary data cannot earn receipt credit even with a matching marker', () => {
  for (const important of ['ℹ operator warning', '✖ second failure (time)', 'ℹ tests 3', 'extra text', '']) {
    const source = line.repeat(130) + important + '\n' + line.repeat(130);
    assert.equal(clippedDigest(source), null);
    assert.equal(codexDigest(source), null);
    for (const [agent, project] of Object.entries({ codex, claude })) {
      const tracker = receipts(agent);
      tracker.observe(packet(agent, project(source)));
      assert.equal(tracker.mark([entry(source)])[0].received, false);
    }
  }
  for (const project of [clippedDigest, codexDigest]) assert.equal(project(line), null);
});

test('ambiguous clipped reports cannot be assigned to different repair attempts', () => {
  const other = text.slice(0, 6900) + text.slice(6900).replace('another', 'another'.toUpperCase());
  for (const [agent, project] of Object.entries({ codex, claude })) {
    assert.equal(project(text), project(other));
    const tracker = receipts(agent);
    tracker.observe(packet(agent, project(text)));
    assert.ok(tracker.mark([entry(), entry(other)]).every(t => !t.received));
  }
});

test('only the installed guidance and clean initial commit can differ between matched openings', () => {
  for (const agent of ['codex', 'claude']) {
    const body = optimized => {
      const parts = [{ type: 'text', text: guidance + (optimized ? '\n\n' + rule : '') }];
      if (agent === 'claude') parts.push({ type: 'text', text: '<system-reminder>\n# gitStatus\nRecent commits:\n' +
        (optimized ? 'fffffff' : 'aaaaaaa') + ' Initial project\n' });
      parts.push({ type: 'text', text: 'Check the current results.' });
      return { [agent === 'claude' ? 'messages' : 'input']: [{ role: 'user', content: parts }], temperature: 0 };
    };
    const base = initial(agent, 'baseline', body(false));
    const candidate = body(true);
    assert.equal(initial(agent, 'optimized', candidate), base);
    assert.deepEqual(candidate, body(true));
    const content = (candidate.input ?? candidate.messages)[0].content;
    content.at(-1).text += ' Only count failures.';
    assert.notEqual(initial(agent, 'optimized', candidate), base);
    assert.notEqual(initial(agent, 'optimized', { ...body(true), temperature: 1 }), base);
  }
});

test('fresh mixed projects reverse repeat order while exposing the same workload and tool budgets', async () => {
  assert.equal(study.planSha256, 'ce929d455d36958b93396f9685f3b8f7e777efad904fe66c2d0e48c60ffeb1dc');
  assert.equal(study.plan.uses, 200);
  assert.equal(study.plan.limit, 8);
  const earlier = new Set();
  for (const name of ['suite', 'early', 'paired', 'status', 'contract']) {
    const tasks = ['status', 'contract'].includes(name) ? ['exact.json', 'writing.json'] : ['tasks.json'];
    for (const file of ['repairs.json', ...tasks]) {
      for (const t of JSON.parse(await source('../' + name + '/' + file))) earlier.add(t.request);
    }
  }
  assert.equal(study.items.some(t => earlier.has(t.request)), false);
  for (const agent of ['codex', 'claude']) {
    const blocks = study.blocks.filter(t => t.agent === agent);
    assert.deepEqual(blocks.map(b => b.repeat), [1, 1, 2, 2]);
    assert.deepEqual(blocks[0].schedule, blocks[1].schedule);
    assert.deepEqual(blocks[2].schedule, blocks[3].schedule);
    assert.deepEqual(blocks[0].schedule, blocks[2].schedule.toReversed());
    assert.notEqual(blocks[0].arm, blocks[2].arm);
    assert.equal(blocks[0].schedule.length, 18);
  }
  const before = { tool: 'check', received: true, ok: false };
  const save = { tool: 'write_file', ok: true };
  const after = { tool: 'check', received: true, ok: true };
  const working = (...tools) => verifiedFix({ id: 'volume-code-03', executable: true, tools });
  assert.ok(working(before, save, after));
  assert.ok(!working(save, after));
  assert.ok(!working(before, save, after, save));
  assert.ok(!working(before, save, { ...after, received: false }));
});
