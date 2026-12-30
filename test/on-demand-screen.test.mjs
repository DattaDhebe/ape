import test from 'node:test';
import assert from 'node:assert/strict';
import { screen, source } from '../eval/agent/on-demand/screen.mjs';
import { followUp } from '../eval/agent/on-demand/follow-up.mjs';
import { actionStudy } from '../eval/agent/on-demand/action.mjs';

function rejected(result, accepted, perLanguage, unwanted) {
  assert.equal(result.qualified, false);
  assert.equal(result.accepted, accepted);
  assert.deepEqual(result.rows.map(row => row.language), ['en', 'es', 'fr', 'ja']);
  assert.deepEqual(result.rows.map(row => row.hits.length), perLanguage);
  assert.deepEqual(result.rows.flatMap(row => row.unwanted), unwanted);
}

test('the three repair screens keep independent requests and the same selection thresholds', async () => {
  const requests = new Set();
  for (const [name, run] of [['screen', screen], ['follow-up', followUp], ['action', actionStudy]]) {
    const { minimum, perLanguage } = JSON.parse(await source(name + '.json'));
    assert.deepEqual([minimum, perLanguage], [16, 2]);
    const { items } = await run();
    for (const item of items) requests.add(item.request);
  }
  assert.equal(requests.size, 80 + 96 + 96);
});

test('the original repair selector misses two languages and activates on a Japanese control', async () => {
  rejected((await screen()).results, 2, [0, 0, 1, 1], ['n39']);
});

test('the clause selector improves recall but activates on two controls', async () => {
  const { first, candidate } = await followUp();
  rejected(first, 4, [2, 1, 1, 0], ['es24']);
  rejected(candidate, 11, [4, 2, 2, 3], ['es24', 'fr24']);
});

test('the action selector reduces unwanted hints but still fails the delivery gate', async () => {
  const { first, candidate } = await actionStudy();
  rejected(first, 6, [1, 3, 1, 1], ['en10', 'es09', 'es10', 'fr09', 'fr10', 'ja09']);
  rejected(candidate, 4, [0, 2, 1, 1], ['es10', 'ja09']);
});
