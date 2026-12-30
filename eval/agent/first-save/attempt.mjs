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
import { gradeRepair } from './grade.mjs';
import { reads } from './read.mjs';
import { bridge } from './bridge.mjs';

// A call that only proposes an edit gets no credit for a save. Check the
// source at every boundary, including after an exit or the final client turn.
export function snapshots(item) {
  let current = item.files[item.file], first, firstSave = 0, edits = 0, authorized = 0;
  return {
    authorize(turn) {
      assert.ok(Number.isSafeInteger(turn) && turn > 0 && !authorized);
      authorized = turn;
    },
    observe(next) {
      const changed = next !== current;
      if (changed) {
        assert.ok(authorized, 'Unexpected file mutation.');
        current = next;
        if (!edits++) {
          first = current;
          firstSave = authorized;
        }
      }
      authorized = 0;
      return { changed, edits };
    },
    async grade() {
      // After the client exits, run exactly the same public and independent
      // assertions. A single save can reuse its own deterministic grade.
      const firstWorking = edits > 0 && await gradeRepair(item, first);
      const working = edits > 1 ? await gradeRepair(item, current) : firstWorking;
      return { edits, firstSave, firstWorking, working };
    },
  };
}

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

export async function attempt({ open, agent, arm, item, repeat, plan, endpoint, log }) {
  const calls = [], requests = new Set();
  const model = plan.runtime.model, saves = snapshots(item);
  let verified = false, delivered = false, finished = 0, forwarded = 0, problem;
  let read = { sourceRead: 0, testRead: 0, cue: 0 };
  const { result, final } = await open({ agent, arm: 'baseline', item }, ({ run, authorize, cwd }) => {
    const adapter = codec({ agent, arm: 'baseline', item, guidance, model, output: plan.output, cwd, authorize });
    const history = reads({ agent, cwd, item, enabled: arm === 'guide' });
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
      const next = history.apply(body, index, current, !!edits);
      const identity = inputDigest(agent, body);
      if (requests.has(identity)) return fail('invalid');
      requests.add(identity);
      const counter = meter(agent, { ollama: true });
      const parts = [];
      let connected, usage;
      await log({ dispatch: index + 1, ...(index === 0 && { opening: identity }) });
      read = next;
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
        history.observe(original, index);
        call.action = action(original, step);
        if (step.editing) saves.authorize(index + 1);
        delivered = step.final;
        finished++;
        res.end(stream);
      } catch {
        return fail('invalid');
      }
    });
  });
  if (saves.observe(final).changed) verified = false;
  let status = problem;
  if (!status) {
    if (result.capped) status = 'limit';
    else if (result.refused) status = 'invalid';
    else if (agent === 'claude') {
      const parsed = parse(agent, result, calls);
      status = parsed.status === 'complete' && !parsed.answer.trim() ? 'exit' : parsed.status;
    } else status = result.ok && result.stdout?.trim() ? 'complete' : 'exit';
    if (!delivered && status === 'complete') status = 'exit';
  }
  assert.equal(result.count <= plan.limit && forwarded <= result.count, true);
  assert.equal(forwarded, calls.length + Number(status === 'unmetered'));
  return { agent, arm, repeat, id: item.id, language: item.language, status, ...await saves.grade(), verified,
    ...read, forwarded, rejected: result.rejected, editCalls: calls.filter(c => c.action === 'edit').length, calls };
}
