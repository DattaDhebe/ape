import assert from 'node:assert/strict';
import { readText, sha256 } from '../../run.mjs';
import { rolePart } from '../common/role.mjs';
import { version, serve } from '../route/client.mjs';
import { send } from '../route/native.mjs';
import { withMeter } from '../revision/meter.mjs';
import { checkUsage } from '../recurring/protocol.mjs';
import { usage } from '../refresh/native.mjs';
import { inputDigest } from '../steady/stability.mjs';
import { adaptCodex, codexContext } from '../../../profiles/ollama.mjs';
import { projectTurn } from '../../../profiles/context.mjs';
import { withHomeSlot } from '../../../profiles/home.mjs';
import { withProject } from '../../../scripts/check-setup.mjs';
import { withoutInference } from '../../../scripts/mock-turn.mjs';
import { agents, project, installed } from './panel.mjs';

export async function environment(study, work) {
  for (const agent of agents) version(study, agent);
  await withProject(p => withHomeSlot(slot => work({ ...p, slot })));
}

export function inspectTurn(study, b, request, event) {
  const { original: packet, source } = event;
  const { agent } = b;
  const expected = study.plan;
  const guide = installed(b) ? study.guide : '';
  const { toolsHash, developerParts } = expected.tools[agent];
  const codex = agent === 'codex';
  const history = codex ? packet.input : packet.messages;
  const role = codex ? rolePart(agent, packet) : packet.system?.[2];
  if (source !== guide || event.agent !== agent || event.request !== request ||
      packet.model !== expected.runtime.model || sha256(role?.text ?? '') !== expected.roles[agent] ||
      sha256(JSON.stringify(packet.tools ?? [])) !== toolsHash ||
      !Array.isArray(history) || history.some(m => m.role === 'assistant') ||
      history.findLast(m => m.role === 'user')?.content.at(-1)?.text !== request ||
      installed(b) && projectTurn(agent, packet, request, guide, [])?.guide !== guide) {
    throw Error('Unexpected client, project, tools, role or request.');
  }
  assert.deepEqual(event.runtime, expected.runtime);
  const adapted = codex ? adaptCodex(packet) : { packet, parts: 0 };
  assert.equal(adapted.parts, developerParts);
  const body = adapted.packet;
  const stream = JSON.stringify(body);
  assert.equal(stream.split(study.guide).length - 1, Number(installed(b)));
  assert.equal(stream.split(JSON.stringify(request).slice(1, -1)).length - 1, 1);
  // Check invariant inputs separately. Project discovery can change the
  // message layout, git status and instruction context after setup.
  const settings = sha256(JSON.stringify([agent, packet.model, role.text, packet.tools, request,
    packet.reasoning, packet.thinking, packet.temperature, packet.top_p, packet.max_tokens, packet.max_output_tokens]));
  return { opening: inputDigest(agent, body), settings };
}

export async function native(env, study, b, work, mock = false) {
  const { agent } = b, { runtime } = study.plan;
  const server = mock ? fn => withoutInference(runtime, fn) :
    fn => serve({ models: { [b.arm]: runtime } }, b, fn);
  const meterFor = agent === 'codex' ? withMeter : (endpoint, fn) => fn(endpoint, null);
  await project(env, study, b, () => server(endpoint => meterFor(endpoint, (url, meter) => work(async request => {
    let checked, reply, status = 'client';
    meter?.reset();
    const inspect = event => {
      if (checked) throw Error('Unexpected second inference.');
      checked = inspectTurn(study, b, request, event);
      return event.original;
    };
    try {
      reply = await send({ agent, cwd: env.cwd, request, endpoint: url, model: runtime.model, inspect, slot: env.slot });
    } catch (err) {
      if (mock && checked && err.message.startsWith(agent + ' failed (')) return checked;
      const cost = await meter?.read();
      if (!cost || !checked || err.message !== agent + ' failed (1).') throw err;
      reply = { answer: '', runtime, ...cost };
      status = 'metered-exit';
    }
    assert.ok(!mock && checked);
    assert.deepEqual(reply.runtime, runtime);
    if (meter && status === 'client') {
      const charge = await meter.read();
      if (charge) {
        assert.deepEqual(charge, usage(reply));
        status = 'verified';
      }
    }
    const response = await fetch(endpoint + '/api/ps', { redirect: 'error', signal: AbortSignal.timeout(5000) });
    const models = (await response.json()).models;
    if (!response.ok || models?.length !== 1 || models[0].context_length !== codexContext ||
        models[0].digest !== runtime.digest) throw Error('Inconsistent model or context.');
    checkUsage(reply);
    return { ...checked, status, answer: reply.answer, ...usage(reply) };
  }))));
}

export async function practice(study) {
  const [sample] = JSON.parse(await readText(new URL('practice.json', import.meta.url)));
  await environment(study, async env => {
    for (const agent of agents) {
      const seen = [];
      for (const arm of ['original', 'installed', 'replicate']) {
        await native(env, study, { arm, agent }, async ask => {
          seen.push(await ask(sample.instruction + '\n\n' + sample.data));
        }, true);
      }
      assert.ok(seen[0].opening === seen[2].opening && seen[0].opening !== seen[1].opening &&
        new Set(seen.map(v => v.settings)).size === 1);
      console.log(agent, 'fresh project, setup and undo matched');
    }
  });
}
