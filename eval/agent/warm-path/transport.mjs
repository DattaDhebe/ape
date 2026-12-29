import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { sha256 } from '../../run.mjs';
import { parseTurn } from '../collect.mjs';
import { executable } from '../runtime.mjs';
import { bridge } from '../workspace/bridge.mjs';
import { meter } from '../workspace/meter.mjs';
import { postLocal } from '../grounded/transport.mjs';
import { whileBuffered } from '../metering/wait.mjs';
import { requestKey } from '../../../profiles/remember.mjs';
import { projectTurn } from '../../../profiles/context.mjs';
import { adaptCodex } from '../../../profiles/ollama.mjs';
import { guide } from './client.mjs';

export function version(plan, agent) {
  const v = execFileSync(executable(agent), ['--version'], { encoding: 'utf8', windowsHide: true });
  assert.equal(v.trim(), plan.agents[agent]);
}

// Match the complete native openings on a comparison copy. Never send
// normalized paths, guide text, or metadata to the provider.
export function opening({ agent, arm, plan, request, home, cwd }, packet) {
  assert.ok(['baseline', 'installed', 'optimized'].includes(arm));
  const codex = agent === 'codex';
  const stable = arm === 'optimized';
  const source = guide(arm);
  const copy = structuredClone(packet);
  const messages = codex ? copy.input : copy.messages;
  assert.equal(sha256(JSON.stringify(copy.tools ?? [])), plan.tools[agent]);
  assert.ok(projectTurn(agent, copy, request, source, [])?.guide === source);
  const count = text => JSON.stringify(copy).split(JSON.stringify(text).slice(1, -1)).length - 1;
  assert.ok(count(source) === 1 && count(request) === 1);
  const project = messages.find(m => m.role === 'user').content[0];
  project.text = project.text.replace(source, guide('baseline'));
  if (codex) {
    const path = home.replaceAll('\\', '/');
    const part = copy.input[1].content[0];
    assert.ok(copy.input[1].role === 'developer' && part.text.includes(path));
    part.text = part.text.replaceAll(path, '[private home]');
    assert.equal(sha256(copy.input[0].content[0].text), plan.roles.codex);
  } else {
    assert.equal(agent, 'claude');
    const attributed = copy.system[0]?.text?.startsWith('x-anthropic-billing-header:');
    assert.equal(attributed, !stable);
    const meta = JSON.parse(copy.metadata.user_id);
    assert.equal(meta.cc_entrypoint, stable ? undefined : 'sdk-cli');
    delete meta.cc_entrypoint;
    copy.metadata.user_id = JSON.stringify(meta);
    if (attributed) {
      assert.ok(/^x-anthropic-billing-header: cc_version=2\.1\.351\.[0-9a-f]{3}; cc_entrypoint=sdk-cli;$/.test(copy.system[0].text));
      copy.system.shift();
    }
    assert.equal(copy.system.length, 2);
    assert.equal(sha256(copy.system[1].text), plan.roles.claude);
  }
  const key = requestKey({ agent, original: copy, source: guide('baseline'), runtime: plan.runtime, request },
    cwd, plan.agents[agent]);
  assert.ok(key);
  const body = codex ? adaptCodex(packet).packet : { ...packet };
  body.temperature = plan.temperature;
  body[codex ? 'max_output_tokens' : 'max_tokens'] = plan.output;
  return { key, body };
}

export async function ask({ launch, agent, arm, plan, request, match, endpoint, charge }) {
  return launch(request, async ({ home, cwd, run }) => {
    let usage, missing = false;
    const result = await bridge({ agent, run, model: plan.runtime.model, limit: 1 },
      async ({ packet, path, res, reject }) => {
        const { key, body } = opening({ agent, arm, plan, request, home, cwd }, packet);
        match(key, home);
        if (!endpoint) return reject();
        const counter = meter(agent, { ollama: true });
        const parts = [];
        const signal = AbortSignal.timeout(240000);
        let connected;
        try {
          ({ connected } = await whileBuffered(res, () => postLocal(endpoint, path, body, signal, bytes => {
            counter.push(bytes);
            parts.push(bytes);
          })));
        } catch (error) {
          if (!signal.aborted) throw error;
          missing = true;
          return reject();
        }
        try { usage = counter.finish(); }
        catch {
          missing = true;
          return reject();
        }
        await charge(usage);
        assert.ok(usage.output <= plan.output &&
          usage.input + usage.cacheRead + usage.cacheWrite + usage.output < plan.context);
        if (!connected) return reject();
        res.end(Buffer.concat(parts));
      });
    if (!endpoint) {
      assert.ok(!result.ok && !usage);
      return;
    }
    if (missing) return { status: 'unmetered', answer: '' };
    assert.ok(usage && result.count === 1);
    if (!result.ok || result.capped) return { status: 'exit', answer: '' };
    let turn;
    try { turn = parseTurn(agent, result.stdout); }
    catch { return { status: 'exit', answer: '' }; }
    const { answer, ...totals } = turn;
    assert.deepEqual(totals, usage);
    return { status: 'complete', answer };
  });
}

// Full paths and comparison keys are transient. This is the only state
// shared between setups. No model response, vote or client file crosses.
export function matching(agent, length) {
  const keys = new Map(), seen = new Set(), stable = new Set();
  return {
    accept(arm, id, key, home) {
      if (agent === 'codex' && arm === 'optimized') {
        stable.add(home);
        assert.equal(stable.size, 1);
      } else {
        assert.ok(!seen.has(home));
        seen.add(home);
      }
      const entry = keys.get(id) ?? { key, arms: new Set() };
      assert.ok(entry.key === key && !entry.arms.has(arm), 'Different native openings.');
      entry.arms.add(arm);
      keys.set(id, entry);
    },
    finish() {
      assert.ok(keys.size === length && [...keys.values()].every(k => k.arms.size === 3));
      assert.equal(stable.size, agent === 'codex' ? 1 : 0);
      assert.equal(seen.size, (agent === 'codex' ? 2 : 3) * length);
    },
  };
}

const practice = [
  'What is the name of the next station? The map says our train goes to Oaktree next. Give the name alone.',
  '¿Qué número sigue después de siete? Responde en una oración.',
];

export async function probe(plan, project) {
  for (const agent of Object.keys(plan.agents)) {
    version(plan, agent);
    const check = matching(agent, practice.length);
    for (const arm of ['baseline','installed','optimized']) {
      await project(agent, arm, async launch => {
        for (const [id, request] of practice.entries()) {
          await ask({ launch, agent, arm, plan, request, match: (key, home) => check.accept(arm, id, key, home) });
        }
      });
    }
    check.finish();
    console.log(agent, 'matched both practice requests across all three setups.');
  }
}
