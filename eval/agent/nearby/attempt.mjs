import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { bridge } from '../workspace/bridge.mjs';
import { meter } from '../workspace/meter.mjs';
import { parse } from '../finish/transport.mjs';
import { postLocal } from '../grounded/transport.mjs';
import { whileBuffered } from '../metering/wait.mjs';
import { inputDigest } from '../steady/stability.mjs';
import { codec } from './codec.mjs';
import { frames } from './frames.mjs';
import { guidance } from './client.mjs';
import { gradeRepair } from './grade.mjs';

export async function attempt({ open, agent, arm, item, repeat, plan, endpoint, firstInput, charge, pilot = false }) {
  const calls = [], requests = new Set(), reported = new Set();
  const model = plan.runtime.model;
  let previous = item.files[item.file], edits = 0, hints = 0, verified = false;
  let editing = false, delivered = false, finished = 0, problem;
  function observe(current) {
    if (current !== previous) {
      assert.ok(editing, 'Unexpected file mutation.');
      previous = current;
      edits++;
      verified = false;
    }
    editing = false;
  }
  const { result, final } = await open({ agent, arm, item }, ({ run, authorize, cwd }) => {
    const adapter = codec({ agent, arm, item, guidance, model, output: plan.output, cwd, authorize });
    return bridge({ agent, model, limit: plan.limit, run }, async ({ packet, index, res, path, reject }) => {
      const fail = why => {
        if (!problem || why === 'unmetered') problem = why;
        reject();
      };
      if (problem || delivered || index !== finished) return fail('invalid');
      const current = await readFile(join(cwd, item.file), 'utf8');
      if (problem) return reject();
      const changed = current !== previous;
      observe(current);
      const { body, hash, checks, notes } = adapter.prepare(packet, index);
      assert.equal(hash, plan.tools[agent], 'Changed tool or reasoning settings.');
      const identity = inputDigest(agent, body);
      if (!index) firstInput(identity);
      if (requests.has(identity)) return fail('invalid');
      requests.add(identity);
      const counter = meter(agent, { ollama: true });
      const parts = [];
      let connected, usage;
      try {
        ({ connected } = await whileBuffered(res, () => postLocal(endpoint, path, body,
          AbortSignal.timeout(600000), chunk => {
            parts.push(chunk);
            counter.push(chunk);
          })));
        usage = counter.finish();
      } catch (error) {
        if (pilot) console.log('Unknown usage', error.message.slice(0, 90), Buffer.concat(parts).length);
        return fail('unmetered');
      }
      calls.push(usage);
      await charge(usage);
      if (usage.output > plan.output ||
          usage.input + usage.cacheRead + usage.cacheWrite + usage.output >= plan.context) return fail('limit');
      assert.ok(notes >= hints && notes <= hints + Number(changed) && notes <= edits &&
        (arm === 'nearby' || !notes), 'Invalid hint delivery.');
      hints = notes;
      for (const id of checks) {
        if (!reported.has(id) && !changed && edits) verified = true;
        reported.add(id);
      }
      if (!connected || problem) return fail('exit');
      const reply = JSON.parse(Buffer.concat(parts).toString('utf8'));
      if (pilot) console.log(agent, arm, index, usage, (reply.output ?? reply.content).map(x => x.name ?? x.type),
        { edits, hints, verified });
      if (reply.status === 'incomplete' || reply.stop_reason === 'max_tokens') return fail('limit');
      try {
        const step = adapter.decode(reply, current.replaceAll('\r\n', '\n'));
        editing = step.editing;
        delivered = step.final;
        const stream = frames(agent, reply);
        finished++;
        res.end(stream);
      } catch (error) {
        if (pilot) console.log('Invalid model output', error.name);
        return fail('invalid');
      }
    });
  });
  observe(final);
  const working = edits > 0 && await gradeRepair(item, final);
  let status = problem;
  if (!status) {
    if (result.capped) status = 'limit';
    else if (agent === 'claude') {
      const parsed = parse(agent, result, calls);
      status = parsed.status === 'complete' && !parsed.answer.trim() ? 'exit' : parsed.status;
    }
    else status = result.ok && result.stdout?.trim() ? 'complete' : 'exit';
    if (!delivered && status === 'complete') status = 'exit';
  }
  return { agent, arm, repeat, id: item.id, language: item.language, status, working, verified, edits, hints, calls };
}
