import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { readText } from '../../run.mjs';
import { withProject } from '../prefix/probe.mjs';
import { units, checkUsage } from '../recurring/protocol.mjs';
import { withMeter } from '../revision/meter.mjs';
import { version, policy, serve } from '../route/client.mjs';
import { send } from '../route/native.mjs';
import { inputDigest } from '../steady/stability.mjs';
import { withHomeSlot } from '../../../profiles/home.mjs';
import { adaptCodex, codexContext } from '../../../profiles/ollama.mjs';
import { recordRequest } from '../../../profiles/recurring.mjs';
import { withoutInference } from '../../../scripts/mock-turn.mjs';

export const usage = row => Object.fromEntries(units.map(k => [k, row[k]]));
export const zero = Object.fromEntries(units.map(k => [k, 0]));

export async function environment(plan, fn) {
  for (const agent of Object.keys(plan.agents)) version({ plan }, agent);
  await withProject(async cwd => {
    for (const name of ['AGENTS.md', 'CLAUDE.md']) await writeFile(join(cwd, name), plan.rule);
    await withHomeSlot(slot => fn({ plan, cwd, slot }));
  });
}

export async function native({ plan, cwd, slot }, block, fn, mock = false) {
  const { agent, arm } = block;
  const { runtime, tools, guide } = plan;
  const pinned = { guide, tools, models: { [arm]: runtime } };
  const server = mock ? work => withoutInference(runtime, work) : work => serve(pinned, block, work);
  const meterFor = agent === 'codex' ? withMeter : (endpoint, work) => work(endpoint, null);
  await server(endpoint => meterFor(endpoint, (url, meter) => fn(async request => {
    meter?.reset();
    let reply, opening, status = 'client';
    const inspect = event => {
      const packet = policy(pinned, block, event);
      if (opening || packet !== event.original || request !== event.request) throw Error('Unexpected request.');
      const adapted = agent === 'codex' ? adaptCodex(packet) : { packet, parts: 0 };
      assert.equal(adapted.parts, tools[agent].developerParts);
      opening = inputDigest(agent, adapted.packet);
      return packet;
    };
    try {
      reply = await send({ agent, cwd, request, endpoint: url, model: runtime.model, inspect, slot });
    } catch (e) {
      if (mock && opening && e.message.startsWith(agent + ' failed (')) return { opening };
      const cost = await meter?.read();
      if (!cost || !opening || e.message !== agent + ' failed (1).') throw e;
      reply = { runtime, answer: '', ...cost };
      status = 'metered-exit';
    }
    if (mock || !opening || !same(runtime, reply.runtime)) throw Error('Unexpected native turn.');
    if (meter && status === 'client') {
      const measured = await meter.read();
      if (measured && !same(measured, usage(reply))) throw Error('Conflicting usage.');
      if (measured) status = 'verified';
    }
    checkUsage(reply);
    const res = await fetch(endpoint + '/api/ps', { redirect: 'error', signal: AbortSignal.timeout(5000) });
    const resident = (await res.json()).models;
    if (!res.ok || resident?.length !== 1 || resident[0].digest !== runtime.digest ||
        resident[0].context_length !== codexContext) throw Error('Unexpected model or context.');
    return { opening, status, answer: reply.answer, ...usage(reply) };
  })));
}

// Two fresh clients per agent on a practice control, without inference.
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const rp = JSON.parse(await readText(new URL('../recurring/plan.json', import.meta.url)));
  await environment({ ...rp, guide: rp.guides.baseline }, async env => {
    for (const agent of Object.keys(rp.agents)) {
      const seen = new Set();
      for (const arm of ['baseline', 'local']) {
        await native(env, { agent, arm }, async ask => {
          const row = await ask(recordRequest('Return color as JSON.', '{"color":"red"}'));
          seen.add(row.opening);
        }, true);
      }
      console.log(agent, seen.size === 1 ? 'matched' : 'unmatched');
      if (seen.size !== 1) process.exitCode = 1;
    }
  });
}
