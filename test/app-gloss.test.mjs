import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { withGloss } from '../profiles/app-gloss.mjs';
import { protocol, published } from '../eval/agent/gloss/run.mjs';
import { validate } from '../eval/agent/ceiling/report.mjs';

const study = await protocol();
const { classification, extraction } = study.plan.contracts;
const input = [{ role: 'user', type: 'message', content: 'An arbitrary personal note. Never copy this into instructions.' }];
const body = { model: 'qwen3:4b-instruct', stream: false, temperature: 0, max_output_tokens: 128, tools: [],
  input, instructions: 'Respect the project conventions.' };

test('only registered Kiswahili applications add a fixed note, preserving the request and project rule', () => {
  for (const [task, contract] of [['support', classification], ['pickup', extraction]]) {
    const original = structuredClone(body);
    const response = withGloss(body, task, 'sw', contract);
    assert.ok(response.instructions.startsWith(body.instructions + '\n\n'));
    assert.ok(!response.instructions.includes(input[0].content));
    assert.deepEqual({ ...response, instructions: body.instructions }, original);
    assert.deepEqual(body, original);
    assert.equal(withGloss(response, task, 'sw', contract), response);
    for (const locale of ['en', 'ar', 'SW', undefined]) assert.equal(withGloss(body, task, locale, contract), body);
    for (const override of [{ model: 'different' }, { tools: [{}] }, { instructions: '' }, { text: {} },
      { temperature: 1 }, { max_output_tokens: 16 }, { previous_response_id: 'previous' }]) {
      const other = { ...body, ...override };
      assert.equal(withGloss(other, task, 'sw', contract), other);
    }
  }
  for (const [task, contract] of [['pickup', classification], ['support', extraction], ['toString', classification],
    ['other', extraction], ['support', { labels: ['access', 'billing', 'other'] }]]) {
    assert.equal(withGloss(body, task, 'sw', contract), body);
  }
});

test('all 18 held-out inputs keep both caps at 128 with one permitted retry per attempt', async () => {
  const ledger = JSON.parse(await readFile(new URL('../eval/agent/gloss/evidence.json', import.meta.url)));
  const rows = validate(study, ledger);
  assert.equal(rows.length, 144);
  const all = await published();
  assert.equal(all.length, 72);
  for (const r of all.filter(r => r.task === 'all' && !r.repeat && r.language === 'all')) {
    for (const arm of ['baseline', 'optimized']) {
      const calls = rows.filter(t => t.agent === r.agent && t.arm === arm).flatMap(t => t.calls);
      const prices = calls.map(({ charge: c }) => c.input + 0.1 * c.cacheRead + 1.25 * c.cacheWrite + 4 * c.output);
      const result = r[arm];
      assert.equal(calls.length, result.calls);
      assert.equal(result.attempts, 36);
      assert.equal(result.calls, 36 + result.retries);
      assert.equal(result.success, result.first + result.recovered);
      assert.ok(Math.abs(prices.reduce((a,b) => a+b, 0) / 1e6 - result.spend) < 1e-12);
    }
  }
});
