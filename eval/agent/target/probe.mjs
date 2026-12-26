import assert from 'node:assert/strict';
import { execute } from './transport.mjs';

export async function probe(open, plan) {
  const examples = [
    ['Write a 28-40 word invitation to a volunteer picnic on Saturday morning.', true],
    ['Write a JavaScript function that counts messages of 28 to 40 words.', false],
  ];
  for (const agent of Object.keys(plan.agents)) {
    for (const [request, eligible] of examples) {
      let reference;
      for (const arm of ['baseline', 'short', 'target', 'fixed']) {
        let seen = false;
        await execute({ open, plan, agent, arm, item: { id: 'probe', request },
          endpoint: 'http://127.0.0.1:1', practice: true,
          firstInput(key, changed) {
            assert.ok(key && !seen);
            seen = true;
            assert.equal(key, reference ??= key);
            assert.equal(changed, arm === 'fixed' || eligible && arm === 'target');
          },
        });
        assert.ok(seen);
      }
    }
    console.log(agent, 'eight matched openings, two fixed cues, one numeric cue and one program-output veto.');
  }
}
