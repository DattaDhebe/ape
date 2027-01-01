import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { meter } from '../workspace/meter.mjs';
import { parse } from '../finish/transport.mjs';
import { postLocal } from '../grounded/transport.mjs';
import { whileBuffered } from '../metering/wait.mjs';
import { inputDigest } from '../steady/stability.mjs';
import { codec } from '../nearby/codec.mjs';
import { frames } from '../nearby/frames.mjs';
import { guidance } from '../nearby/client.mjs';
import { snapshots } from '../first-save/attempt.mjs';
import { bridge } from '../first-save/bridge.mjs';
import { openingHash, project } from './project.mjs';

// Use the first-save transport and grade saved files independently. The
// client's delivered text is kept locally only for exact grading and review.
function action(reply, step) {
  if (step.editing) return 'edit';
  if (step.final) return 'final';
  const names = new Set((reply.output ?? reply.content).map(p => p.name).filter(Boolean));
  if (names.size !== 1) return 'mixed';
  const [name] = names;
  if (name === 'mcp__repo__list_files') return 'list';
  if (name === 'mcp__repo__check') return 'check';
  return 'read';
}

export async function attempt({ open, agent, arm, item, plan, guides, endpoint, log }) {
  const calls = [], requests = new Set();
  const model = plan.runtime.model, saves = snapshots(item);
  let verified = false, delivered = false, finished = 0, forwarded = 0, problem;
  const { result, final } = await open({ agent, arm: 'baseline', item }, ({ run, authorize, cwd }) => project(cwd, arm, guides, () => {
    const adapter = codec({ agent, arm: 'baseline', item, guidance, model, output: plan.output, cwd, authorize });
    return bridge({ agent, model, limit: plan.limit, run }, async ({ packet, index, res, path, reject }) => {
      let sent = false;
      const fail = why => {
        if (!problem || why === 'unmetered') problem = why;
        reject(sent);
      };
      if (problem || delivered || index !== finished) return fail('invalid');
      const current = await readFile(join(cwd, item.file), 'utf8');
      if (problem) return reject(false);
      const { edits, changed } = saves.observe(current);
      if (changed) verified = false;
      const { body, hash, checks, notes } = adapter.prepare(packet, index);
      assert.ok(!notes && hash === plan.tools[agent], 'Changed project hook, tools or reasoning settings.');
      const identity = inputDigest(agent, body);
      if (requests.has(identity)) return fail('invalid');
      requests.add(identity);
      const counter = meter(agent, { ollama: true });
      const parts = [];
      let connected, usage;
      await log({ dispatch: index + 1, ...(index === 0 && { opening: openingHash(agent, body, guides[arm]) }) });
      sent = true;
      forwarded++;
      try {
        ({ connected } = await whileBuffered(res, () => postLocal(endpoint, path, body,
          AbortSignal.timeout(600000), chunk => {
            parts.push(chunk);
            counter.push(chunk);
          })));
        usage = counter.finish();
      } catch {
        return fail('unmetered');
      }
      await log({ charge: usage });
      const call = { ...usage, action: 'invalid' };
      calls.push(call);
      if (checks.size && !changed && edits) verified = true;
      const reply = JSON.parse(Buffer.concat(parts).toString('utf8'));
      if (usage.output >= plan.output || usage.input + usage.cacheRead + usage.cacheWrite + usage.output >= plan.context ||
          reply.status === 'incomplete' || reply.stop_reason === 'max_tokens') {
        call.action = 'limit';
        return fail('limit');
      }
      if (!connected || problem) {
        call.action = 'exit';
        return fail('exit');
      }
      try {
        const original = structuredClone(reply);
        const step = adapter.decode(reply, current.replaceAll('\r\n', '\n'));
        const stream = frames(agent, reply);
        call.action = action(original, step);
        if (step.editing) saves.authorize(index + 1);
        delivered = step.final;
        finished++;
        res.end(stream);
      } catch {
        return fail('invalid');
      }
    });
  }));
  if (saves.observe(final).changed) verified = false;
  let status = problem, answer = '';
  if (!status) {
    if (result.capped) status = 'limit';
    else if (result.refused) status = 'invalid';
    else if (agent === 'claude') {
      const parsed = parse(agent, result, calls);
      answer = parsed.answer;
      status = parsed.status === 'complete' && !parsed.answer.trim() ? 'exit' : parsed.status;
    } else {
      answer = result.stdout ?? '';
      status = result.ok && answer.trim() ? 'complete' : 'exit';
    }
    if (!delivered && status === 'complete') status = 'exit';
  }
  assert.equal(result.count <= plan.limit && forwarded <= result.count, true);
  assert.equal(forwarded, calls.length + Number(status === 'unmetered'));
  const { edits, firstWorking, working } = await saves.grade();
  return { status, edited: edits > 0, firstWorking, working, verified,
    missing: status === 'unmetered', calls, answer: status === 'complete' ? answer.trim() : '' };
}
