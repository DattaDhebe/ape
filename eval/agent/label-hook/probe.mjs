import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { readText } from '../../run.mjs';
import { withProjects } from './client.mjs';
import { execute } from './transport.mjs';

export const examples = [
  'Use Moon for orders with pending checks, Sun for confirmed orders and Rain for anomalies. A second check remains. Return only the label.',
  'Use Moon for orders with pending checks, Sun for confirmed orders and Rain for anomalies. A second check remains. Explain the decision.',
];

export async function check(open, plan, agent, request, expected) {
  let first;
  for (const arm of ['baseline', 'optimized']) {
    let count = 0;
    await execute({ open, endpoint: 'http://127.0.0.1:1', agent, arm, item: { request }, plan, probe: true,
      firstInput(hash, active) {
        assert.ok(hash && !count++);
        assert.equal(active, arm === 'optimized' && expected);
        if (first) assert.equal(hash, first, 'Settings, instructions or user text differed.');
        first = hash;
      },
    });
    assert.equal(count, 1);
  }
}

export async function preflight(open, plan) {
  for (const agent of Object.keys(plan.agents)) {
    for (const [i, request] of examples.entries()) await check(open, plan, agent, request, !i);
    console.log(agent, 'matched both openings with one reminder on the positive request only.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const parent = JSON.parse(await readText(new URL('../native/plan.json', import.meta.url)));
  await withProjects(open => preflight(open, { ...parent, output: 256, limit: 3 }));
}
