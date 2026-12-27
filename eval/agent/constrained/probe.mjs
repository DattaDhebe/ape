import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { withFixture } from '../native/fixture.mjs';
import { withLocalServer } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';
import { session, version, infer } from './native.mjs';

const model = 'qwen3:4b-instruct';
const request = 'أعد اسم اللون بالإنجليزية فقط. Return only blue or green. The color is blue.';
export async function preflight(open, agent, endpoint) {
  let opening, hash;
  const observed = [];
  for (const active of [false, true]) {
    const result = await session(open, { agent, active, model, request, output: 128,
      contract: { labels: ['blue', 'green'] },
      check(h, o) {
        hash ??= h;
        opening ??= o;
        assert.equal(h, hash);
        assert.equal(o, opening);
      },
      async generate(body) {
        assert.equal(Boolean(body.text), active);
        if (endpoint) return infer(endpoint, body, 128);
        return { usage: { input: 1200, cacheRead: 82, cacheWrite: 0, output: 5, extraCost: 0 },
          text: active ? '"blue"' : 'blue', complete: true };
      },
      charge(usage) { observed.push({ active, usage }); },
    });
    Object.assign(observed.at(-1), { status: result.status, correct: result.answer === 'blue' });
    if (!endpoint) assert.ok(result.status === 'complete' && result.answer === 'blue', 'Scripted delivery failed.');
  }
  return { version: version(agent), hash, observed };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const check = endpoint => withFixture(async open => {
    if (endpoint) console.log(JSON.stringify(await localModel(model, endpoint)));
    for (const agent of ['codex', 'claude']) console.log(agent, JSON.stringify(await preflight(open, agent, endpoint)));
  });
  if (process.argv[2] === 'local') await withLocalServer(check, { context: 12288, warm: true });
  else await check();
}
