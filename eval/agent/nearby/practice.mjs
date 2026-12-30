// One public example outside the repair panel. Never collect this as evidence.
import assert from 'node:assert/strict';
import { readText } from '../../run.mjs';
import { withProjects } from './client.mjs';
import { sample } from './probe.mjs';
import { attempt } from './attempt.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';

const plan = JSON.parse(await readText(new URL('plan.json', import.meta.url)));
await withProjects(async open => {
  for (const agent of ['codex', 'claude']) {
    if (process.argv[2] && process.argv[2] !== agent) continue;
    await withLocalServer(async endpoint => {
      await waitForCold(endpoint);
      assert.deepEqual(await localModel(plan.runtime.model, endpoint), plan.runtime);
      const item = { ...sample, id: 'practice', language: 'en', tests: [{ input: 6, expected: 12 }] };
      const result = await attempt({ open, agent, arm: 'nearby', item, repeat: 1, plan, endpoint,
        firstInput() {}, charge() {}, pilot: true });
      const { status, working, verified, edits, hints } = result;
      console.log(agent, status, { working, verified, edits, hints });
    }, { context: plan.context, warm: true });
  }
});
