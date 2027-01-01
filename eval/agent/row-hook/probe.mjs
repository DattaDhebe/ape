import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { readText } from '../../run.mjs';
import { withProjects } from './client.mjs';
import { execute } from './transport.mjs';

const files = { 'stock.json': JSON.stringify([
  { sku: 'AA-5709', aisle: 'V-69', units: 14, bin: 'D-483' },
  { sku: 'AZ-1308', aisle: 'W-26', units: 2, bin: 'B-298' },
], null, 2) + '\n' };
const prompt = 'What is the bin for AA-5709 in stock.json? Return only the value.';
export async function probe(open, plan, agent) {
  for (const [request, eligible] of [[prompt, true], ['Do not open stock.json. ' + prompt, false]]) {
    let first;
    for (const arm of ['baseline', 'optimized']) {
      const row = await execute({ open, plan, item: { request, files }, agent, arm,
        endpoint: 'http://127.0.0.1:1', probe: true });
      assert.equal(row.active, arm === 'optimized' && eligible);
      if (first) assert.equal(row.opening, first, 'Unmatched openings.');
      first = row.opening;
    }
  }
  console.log(agent, 'verified one native attachment, silent fallback and exact opening controls.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const plan = JSON.parse(await readText(new URL('../label-hook/plan.json', import.meta.url)));
  await withProjects(async open => {
    for (const agent of Object.keys(plan.agents)) await probe(open, { ...plan, limit: 6, output: 512 }, agent);
  });
}
