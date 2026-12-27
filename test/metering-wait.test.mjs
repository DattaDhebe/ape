import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { whileBuffered } from '../eval/agent/metering/wait.mjs';
import { scripted } from '../eval/agent/metering/probe.mjs';

function stream() {
  return {
    writes: [],
    writeHead(code, headers) {
      assert.equal(this.headersSent, undefined);
      assert.equal(code, 200);
      assert.equal(headers['content-type'], 'text/event-stream');
      this.headersSent = true;
    },
    write(part) { this.writes.push(part); },
  };
}

test('the buffered wait sends only comments and stops immediately on settlement', async () => {
  const res = stream();
  const result = await whileBuffered(res, async () => {
    await delay(24);
    return 42;
  }, 5);
  assert.ok(result.comments >= 2);
  assert.equal(result.result, 42);
  assert.ok(result.connected);
  await delay(12);
  assert.equal(res.writes.length, result.comments);
  assert.ok(res.writes.every(item => item === ': waiting\n\n'));
});

test('errors stop comments, disconnection preserves the full cost and backpressure skips writes', async () => {
  const res = stream();
  await assert.rejects(whileBuffered(res, async () => { throw Error('No valid charge'); }, 5), /No valid/);
  await delay(15);
  assert.equal(res.writes.length, 1);
  const reply = await whileBuffered({ ...stream(), destroyed: true }, async () => scripted('m', 1).charge);
  assert.equal(reply.connected, false);
  assert.equal(reply.comments, 0);
  assert.equal(reply.result.output, 2048);
  const held = await whileBuffered({ ...stream(), writableNeedDrain: true }, async () => 1);
  assert.equal(held.comments, 0);
  await assert.rejects(whileBuffered(stream(), async () => 1, 0));
});

test('recorded native controls reconcile the scripted counters including the delayed suffix', async () => {
  const report = JSON.parse(await readFile(new URL('../eval/agent/metering/results.json', import.meta.url)));
  assert.equal(report.version, '2.1.351 (Claude Code)');
  assert.deepEqual(report.trials.map(t => t.sequence), ['te', 'me', 'tme', 'ttttmme', 'ttttttme', 'tme', 'tme']);
  for (const [i, t] of report.trials.entries()) {
    const calls = [...t.sequence].slice(0, t.replies).map((kind, index) => scripted(kind, index, t.provisional).charge);
    const total = n => ['input', 'cacheRead', 'cacheWrite', 'output'].map(k =>
      calls.slice(0, n).reduce((a, b) => a + b[k], 0));
    assert.deepEqual(t.sum, total(t.replies));
    assert.equal(t.delay, i < 5 ? 0 : 320000);
    assert.equal(t.keepAlive, i === 6);
    const closed = i === 5;
    assert.equal(t.replies, closed ? 2 : t.sequence.length);
    assert.deepEqual(t.cli, closed ? total(1) : t.sum);
    assert.deepEqual(t.close, closed ? [2] : []);
    assert.equal(t.replay, closed);
    assert.equal(t.complete, !closed);
    assert.equal(t.matches, !closed);
  }
});
