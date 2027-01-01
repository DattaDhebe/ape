import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { readText } from '../../run.mjs';
import { sample } from '../first-save/probe.mjs';
import { withProjects } from '../nearby/client.mjs';
import { attempt } from './attempt.mjs';
import { variants } from './project.mjs';

// No held-out request or inference. Use exactly the production trial path,
// ending at a scripted provider. This also tests actual delivery and undo.
export async function probe(open, plan, agent) {
  const model = plan.runtime.model;
  const usage = { input_tokens: 96, output_tokens: 8 };
  const answer = 'Practice.';
  const response = JSON.stringify(agent === 'codex' ? {
    id: 'resp_1', model, status: 'completed', object: 'response',
    usage: { ...usage, total_tokens: 104, input_tokens_details: { cached_tokens: 0 } },
    output: [{ type: 'message', id: 'msg_1', role: 'assistant', content: [
      { type: 'output_text', text: answer, annotations: [] },
    ] }],
  } : {
    id: 'msg_1', type: 'message', role: 'assistant', model, usage, stop_reason: 'end_turn',
    content: [{ type: 'text', text: answer }],
  });
  const server = createServer((req, res) => { req.resume(); res.end(response); });
  const guides = await variants(JSON.stringify(Array.from({ length: 10 }, (_, i) =>
    ({ productCode: 'A' + i, quantityOnHand: i + 2 })), null, 2));
  const openings = [];
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    for (const arm of ['original', 'installed', 'packed']) {
      const row = await attempt({ open, plan, agent, arm, guides, item: { ...sample, tests: [] },
        log(entry) { if (entry.opening) openings.push(entry.opening); },
        endpoint: 'http://127.0.0.1:' + server.address().port });
      assert.equal(row.status, 'complete');
      assert.ok(row.calls.length === 1 && !row.edited && row.answer === answer);
    }
    assert.equal(openings.length, 3);
    assert.equal(new Set(openings).size, 1, 'Mismatched openings.');
    console.log(agent, 'matched all three fresh project setups');
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const plan = JSON.parse(await readText(new URL('../first-save/plan.json', import.meta.url)));
  await withProjects(async open => {
    for (const agent of ['codex', 'claude']) await probe(open, plan, agent);
  });
}
