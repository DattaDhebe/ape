import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { rolePart } from '../common/role.mjs';
import { executable } from '../runtime.mjs';
import { withoutInference } from '../../../scripts/mock-turn.mjs';
import tail from '../../../docs/tail/check.js';
import { tailTurn } from '../../../profiles/tail.mjs';

export function checkOpening(turn, run, expected, previous) {
  assert.ok(run.verified && run.key && (!previous || run.key === previous), 'Unmatched native context');
  const { original, agent } = turn;
  const { selected: choice, packet } = run;
  assert.deepEqual(choice, expected);
  if (!choice) assert.equal(packet, original);
  else {
    const back = structuredClone(packet);
    assert.equal(rolePart(agent, back).text, tail.role);
    const type = agent === 'codex' ? 'input_text' : 'text';
    const messages = agent === 'codex' ? back.input : back.messages;
    const parts = messages.findLast(m => m.role === 'user').content;
    assert.deepEqual(parts.pop(), { type, text: '\n\n' + tail.reminders[choice] });
    assert.equal(parts.at(-1).text, turn.request);
    rolePart(agent, back).text = rolePart(agent, original).text;
    assert.ok(isDeepStrictEqual(back, original), 'Change outside the approved role and reminder.');
  }
}

export async function probe(plan, cwd, slot) {
  for (const [agent, version] of Object.entries(plan.agents)) {
    const opts = { encoding: 'utf8', windowsHide: true };
    assert.equal(execFileSync(executable(agent), ['--version'], opts).trim(), version);
    const request = 'The pickup note says booth 17 closes at noon. The other booth, number 19, closes at three in the afternoon. I need the first booth only. Return only one JSON object with booth as a number and closing as a string.';
    await withoutInference(plan.runtime, async endpoint => {
      let previous;
      for (const [text, active, expected] of [
        [request, false, null], [request, true, 'extraction'], ['Explain this previous message. ' + request, true, null],
      ]) {
        let observed = false;
        const turn = { agent, version, request: text, cwd, endpoint, slot };
        await assert.rejects(tailTurn(turn, active, (input, run) => {
          checkOpening(input, run, expected, text === request ? previous : null);
          observed = true;
          previous = run.key;
        }), e => observed && e.message.startsWith(agent + ' failed ('));
      }
    });
    console.log(agent, 'verified matching setup, bypass, role selection and ambiguity fallback.');
  }
}
