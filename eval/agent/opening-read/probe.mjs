import assert from 'node:assert/strict';
import { bridge } from '../workspace/bridge.mjs';
import { prepare } from '../grounded/prepare.mjs';
import { parse } from '../finish/transport.mjs';
import { localMessage } from '../finish/delivery.mjs';
import { receipts } from '../listing/receipt.mjs';
import { inputDigest } from '../steady/stability.mjs';
import { select, requestRead } from './dispatch.mjs';

export const example = {
  request: 'Fix src/tally.js so the counter increases by one. Test the result.',
  files: { 'src/tally.js': 'function solve(x) { return x - 1; }', 'src/other.js': 'function increment() {}' },
  file: 'src/tally.js', publicTests: [{ input: 5, expected: 6 }, { input: 0, expected: 1 }],
};

export function setup(arm) {
  assert.ok(['baseline', 'counts', 'optimized'].includes(arm));
  return arm === 'baseline' ? 'baseline' : 'counts';
}

export async function checkStable(open, agent, expected) {
  const model = 'qwen3:4b-instruct';
  let base, guide;
  for (const [arm, request, enabled] of [
    ['baseline', example.request, false], ['counts', example.request, false],
    ['optimized', example.request, true], ['optimized', 'Translate this phrase. ' + example.request, false],
  ]) {
    const item = { ...example, request };
    const selected = arm === 'optimized' && select(request, item.files);
    assert.equal(!!selected, enabled);
    const reports = receipts(agent);
    const { result, tools, final } = await open({ agent, arm: setup(arm), item }, (run, markTurn) =>
      bridge({ agent, model, limit: 3, run }, async ({ packet, index, res }) => {
        const { body, hash, paired } = prepare(agent, setup(arm), item, packet, index);
        assert.equal(hash, expected);
        if (!index && request === example.request) {
          const opening = inputDigest(agent, body);
          if (arm === 'baseline') base = paired;
          assert.ok(base && paired === base);
          if (arm === 'counts') guide = opening;
          if (arm === 'optimized') assert.ok(guide && guide === opening);
        }
        if (!index && selected) {
          markTurn(1);
          return requestRead(res, agent, selected);
        }
        reports.observe(body, index + 1);
        return localMessage(res, agent, 'Probe completed.', model);
      }));
    assert.equal(result.count, enabled ? 2 : 1);
    assert.equal(final, example.files[example.file]);
    assert.equal(parse(agent, result, []).answer, 'Probe completed.');
    const actions = reports.mark(tools);
    assert.equal(actions.length, Number(enabled));
    if (enabled) {
      const [a] = actions;
      assert.ok(a.ok && a.tool === 'read_file' && a.source && a.received && a.at === 1 &&
        a.receivedAt === 2 && a.bytes === Buffer.byteLength(final));
    }
  }
  console.log(agent, 'original and installed openings matched. One verified native read and three untouched sessions.');
}
