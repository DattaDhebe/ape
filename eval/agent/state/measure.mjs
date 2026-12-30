import assert from 'node:assert/strict';
import { send, localModel } from '../route/native.mjs';
import { serve } from '../route/client.mjs';
import { withMeter } from '../revision/meter.mjs';
import { withLocalServer } from '../records/recover.mjs';
import { waitForCold as cold } from '../context/cold.mjs';
import { checkUsage } from '../recurring/protocol.mjs';
import { usage } from '../refresh/native.mjs';
import { withoutInference } from '../../../scripts/mock-turn.mjs';
import { projectState } from '../../../profiles/test-state.mjs';
import { inspectTurn } from '../return-code/native.mjs';
import { project } from '../return-code/panel.mjs';
import { primary, profile, practice } from './panel.mjs';

export async function measure(study, env, b, callback, mock = false) {
  const { agent, arm } = b;
  const { runtime } = study.plan;
  const { model } = runtime;
  const compact = arm === 'compact';
  if (!primary.includes(agent)) {
    const { others } = await import('./others.mjs');
    const work = async endpoint => {
      if (!mock) assert.deepEqual(await localModel(model, endpoint), runtime);
      await callback(async t => {
        if (!mock) await cold(endpoint);
        const result = await others({ agent, arm, endpoint, model, original: t.request,
          request: compact ? t.reduced : t.request, mock });
        if (!mock) {
          assert.ok(result.input > 0 && result.output > 0 && result.cacheRead === 0 &&
            result.cacheWrite === 0 && result.input + result.output < 24576);
        }
        return result;
      });
    };
    return mock ? withoutInference(runtime, work) : withLocalServer(work, { warm: false, context: 24576 });
  }

  const setup = { ...b, arm: compact ? 'installed' : arm };
  const target = profile(study.plan, agent, [...study.tasks, practice].map(t => t.instruction));
  const meterFor = agent === 'codex' ? withMeter : (endpoint, fn) => fn(endpoint, null);
  const host = mock ? fn => withoutInference(runtime, fn) :
    fn => serve({ models: { [arm]: runtime } }, b, fn);
  return project(env, study, setup, () => host(endpoint => meterFor(endpoint, (url, meter) => callback(async t => {
    const request = t.request;
    let meta, reply, status = 'client';
    meter?.reset();
    const inspect = event => {
      assert.ok(!meta);
      const packet = compact ? projectState(event, study.plan.agents[agent], target) : event.original;
      assert.equal(packet !== event.original, compact && t.changed);
      if (packet !== event.original) {
        const restored = structuredClone(packet);
        const part = (agent === 'codex' ? restored.input : restored.messages).findLast(m => m.role === 'user').content.at(-1);
        assert.equal(part.text, t.reduced);
        part.text = request;
        assert.deepEqual(restored, event.original);
      }
      meta = inspectTurn(study, setup, request, event);
      return packet;
    };
    try {
      reply = await send({ agent, cwd: env.cwd, request, endpoint: url, model, inspect, slot: env.slot });
    } catch (error) {
      if (mock && meta && error.message.startsWith(agent + ' failed (')) return meta;
      const charge = await meter?.read();
      if (!charge || !meta || error.message !== agent + ' failed (1).') throw error;
      reply = { answer: '', runtime, ...charge };
      status = 'metered-exit';
    }
    assert.ok(meta && !mock);
    assert.deepEqual(reply.runtime, runtime);
    if (meter && status === 'client') {
      const charge = await meter.read();
      if (charge) {
        assert.deepEqual(charge, usage(reply));
        status = 'verified';
      }
    }
    const response = await fetch(endpoint + '/api/ps', { redirect: 'error', signal: AbortSignal.timeout(5000) });
    const { models } = await response.json();
    assert.ok(response.ok && models?.length === 1 && models[0].context_length === target.context &&
      models[0].digest === runtime.digest);
    checkUsage(reply);
    return { ...meta, status, answer: reply.answer, ...usage(reply) };
  }))));
}
