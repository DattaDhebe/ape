import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspect, vary } from '../eval/agent/render/run.mjs';

const data = JSON.parse(await readFile(new URL('../eval/agent/render/results.json', import.meta.url)));
test('the local provider counts every tested field in both orders, including the three tool results', () => {
  const results = inspect(data);
  for (const [client, counts] of Object.entries(results)) {
    for (const [field, values] of Object.entries(counts)) {
      if (field === 'control') continue;
      const delta = client === 'claude' && field === 'role' ? 95 : 96;
      assert.deepEqual(values, [delta, delta]);
    }
  }
  assert.ok(data.template.every(m => m.count === 1));
  const bad = structuredClone(data);
  bad.rounds[1].codex.read.text = 'private';
  assert.throws(() => inspect(bad));
  delete bad.rounds[1].codex.read;
  assert.throws(() => inspect(bad));
});

test('probe changes only a selected field on a copy and rejects ambiguous sources', () => {
  const packet = { tools: [], input: [{ type: 'function_call_output', output: 'Saved.' }] };
  const changed = vary('codex', packet, 'write');
  assert.equal(packet.input[0].output, 'Saved.');
  assert.equal(changed.max_output_tokens, 2);
  assert.ok(changed.input[0].output.length > 100);
  assert.throws(() => vary('codex', packet, 'task'));
  packet.input.push({ ...packet.input[0] });
  assert.throws(() => vary('codex', packet, 'write'));
});
