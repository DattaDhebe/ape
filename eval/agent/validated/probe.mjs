import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { rolePart } from '../common/role.mjs';
import { executable } from '../runtime.mjs';
import { withoutInference } from '../../../scripts/mock-turn.mjs';
import { briefRole } from '../../../profiles/brief.mjs';
import { checkedTurn } from '../../../profiles/validated.mjs';

export function checkOpening(turn, run, expected, previous) {
  assert.ok(run.verified && run.key && (!previous || run.key === previous), 'Unmatched native context');
  const { original, agent } = turn;
  const { choice, packet } = run;
  assert.deepEqual(choice, expected);
  if (!choice) assert.equal(packet, original);
  else {
    const back = structuredClone(packet);
    assert.equal(rolePart(agent, back).text, briefRole(choice.topic));
    rolePart(agent, back).text = rolePart(agent, original).text;
    assert.ok(isDeepStrictEqual(back, original), 'Change outside the approved role.');
  }
}

export async function probe(plan, cwd, slot) {
  for (const [agent, version] of Object.entries(plan.agents)) {
    const opts = { encoding: 'utf8', windowsHide: true };
    assert.equal(execFileSync(executable(agent), ['--version'], opts).trim(), version);
    const request = 'The pickup note says booth 17 closes at noon. Return only one JSON object with booth as a number and closing as a string.';
    await withoutInference(plan.runtime, async endpoint => {
      let previous;
      for (const [text, active, expected] of [
        [request, false, null], [request, true, { topic: 'extraction' }], ['Explain this previous message. ' + request, true, null],
      ]) {
        let observed = false;
        const turn = { agent, version, request: text, cwd, endpoint, slot };
        await assert.rejects(checkedTurn(turn, active, {
          open(input, run) {
            checkOpening(input, run, expected, text === request ? previous : null);
            observed = true;
            previous = run.key;
          },
        }), e => observed && e.message.startsWith(agent + ' failed ('));
      }
    });
    console.log(agent, 'verified matching setup, bypass, role selection and ambiguity fallback.');
  }
}
