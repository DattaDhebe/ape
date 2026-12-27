import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { executable } from '../runtime.mjs';
import { withoutInference } from '../../../scripts/mock-turn.mjs';
import { send } from '../route/native.mjs';
import { opening } from '../../../profiles/echo.mjs';
import policy from '../../../docs/echo/policy.js';

export function checkOpening({ agent, request, original }, run, feedback, previous) {
  assert.ok(run.verified && run.key && (!previous || run.key === previous), 'Unmatched client setup.');
  assert.equal(run.feedback, feedback);
  if (!feedback) return assert.equal(run.packet, original);
  const copy = structuredClone(run.packet);
  const user = (agent === 'codex' ? copy.input : copy.messages).findLast(m => m.role === 'user');
  const type = agent === 'codex' ? 'input_text' : 'text';
  assert.deepEqual(user.content.pop(), { type, text: '\n\n' + policy.feedback });
  assert.equal(user.content.at(-1).text, request);
  assert.deepEqual(copy, original);
}

export async function probe(plan, cwd, slot) {
  const answer = 'function higher(x) { return Math.min(...x); }';
  const request = 'The chart shows the smallest reading. Please fix the function to return the highest number from a nonempty array. Return only the corrected JavaScript function.\n' + answer;
  assert.ok(policy.copied(request, answer));
  for (const [agent, version] of Object.entries(plan.agents)) {
    assert.equal(execFileSync(executable(agent), ['--version'], { encoding: 'utf8', windowsHide: true }).trim(), version);
    await withoutInference(plan.runtime, async endpoint => {
      let key;
      for (const mode of ['stock', 'repeat', 'feedback']) {
        let checked = false;
        await assert.rejects(send({ agent, cwd, endpoint, slot, request, model: plan.runtime.model, inspect(turn) {
          const run = opening(turn, cwd, version, mode === 'stock' ? null : { mode, key, answer });
          checkOpening(turn, run, mode === 'feedback', key);
          key = run.key;
          assert.throws(() => opening(turn, cwd, version, { mode, key, answer: 'different' }));
          assert.throws(() => opening(turn, cwd, version, { mode, key: 'changed', answer }));
          checked = true;
          return run.packet;
        } }), e => checked && e.message.startsWith(agent + ' failed ('));
      }
    });
    console.log(agent, 'matched stock, plain and feedback openings, divergent requests refused.');
  }
}
