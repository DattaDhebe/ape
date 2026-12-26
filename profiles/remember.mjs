import { createHash } from 'node:crypto';
import { send } from '../eval/agent/route/native.mjs';
import { adaptCodex } from './ollama.mjs';
import { estimate } from './tracker.mjs';

const model = 'qwen3:4b-instruct';
const digest = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const identifier = value => typeof value === 'string' && uuid.test(value);
const windowId = value => typeof value === 'string' && identifier(value.slice(0, 36)) && /^:\d+$/.test(value.slice(36));
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const textOnly = text => typeof text === 'string' && text.isWellFormed() && !!text.trim() &&
  Buffer.byteLength(text) <= 16384 && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(text);

// Compare the effective first-turn packet, including the complete system,
// project and user text. Only omit per-launch transport identifiers. Never
// modify what the actual client sends. An unfamiliar layout costs a miss.
function identity({ original, source, request, agent, runtime }, cwd, version) {
  if (!textOnly(request) || !cwd || !version || typeof source !== 'string' || runtime.model !== model ||
      typeof runtime.digest !== 'string' || !/^[a-f0-9]{64}$/.test(runtime.digest) || !runtime.ollama ||
      original.model !== model || original.previous_response_id || original.stream !== true) return;
  const body = structuredClone(original);
  if (agent === 'codex') {
    adaptCodex(body);
    for (const m of body.input) {
      if (typeof m.id === 'string' && m.id.startsWith('msg_') && uuid.test(m.id.slice(4))) delete m.id;
    }
    if (identifier(body.prompt_cache_key)) delete body.prompt_cache_key;
    const meta = body.client_metadata;
    if (meta) {
      if (!record(meta)) return;
      for (const field of ['root_turn_id', 'session_id', 'turn_id', 'thread_id', 'x-codex-installation-id']) {
        if (identifier(meta[field])) delete meta[field];
      }
      if (windowId(meta['x-codex-window-id'])) delete meta['x-codex-window-id'];
      if (meta['x-codex-turn-metadata']) {
        const turn = JSON.parse(meta['x-codex-turn-metadata']);
        if (!record(turn)) return;
        for (const field of ['installation_id', 'session_id', 'turn_id', 'root_turn_id', 'thread_id',
          'context_window_id']) if (identifier(turn[field])) delete turn[field];
        if (windowId(turn.window_id)) delete turn.window_id;
        if (Number.isSafeInteger(turn.turn_started_at_unix_ms)) delete turn.turn_started_at_unix_ms;
        meta['x-codex-turn-metadata'] = turn;
      }
      body.client_metadata = Object.entries(meta).sort(([a], [b]) => a.localeCompare(b));
    }
  } else if (agent === 'claude') {
    if (body.messages?.[0]?.role !== 'user' || body.messages.slice(1).some(m => m.role !== 'system') ||
        !Array.isArray(body.system) || body.tools?.length !== 0) return;
    if (body.metadata?.user_id) {
      const user = JSON.parse(body.metadata.user_id);
      if (!record(user)) return;
      if (identifier(user.session_id)) delete user.session_id;
      if (typeof user.device_id === 'string' && /^[a-f0-9]{64}$/i.test(user.device_id)) delete user.device_id;
      body.metadata.user_id = user;
    }
  } else return;
  const messages = agent === 'codex' ? body.input : body.messages;
  if (messages.findLast(m => m.role === 'user')?.content.at(-1)?.text !== request ||
      messages.some(m => m.content.some(p => p.type !== (agent === 'codex' ? 'input_text' : 'text')))) return;
  return digest([agent, version, cwd, runtime, source, request, body]);
}

export function requestKey(turn, cwd, version) {
  try { return identity(turn, cwd, version); } catch { return; }
}

// One isolated local session. Entries hold a fingerprint and the accepted
// reply. Approval is explicit, is never persisted, and expires after a clear,
// a rejection, an unmatched context for the same question or FIFO eviction.
export function replyStore({ agent, cwd, version, endpoint, slot, observe }) {
  const replies = new Map();
  let busy = false, epoch = 0;
  function clear() { epoch++; replies.clear(); }
  async function ask(request, { retry = false } = {}) {
    if (busy) throw new Error('Finish the pending local turn first.');
    if (typeof request !== 'string' || !request.trim()) throw new Error('A request is required.');
    busy = true;
    const turn = ++epoch, id = digest(request);
    if (retry) replies.delete(id);
    const stop = new Error('Answered from this local session.');
    let blocked, key, forwarded = false;
    try {
      let result;
      try {
        result = await send({ agent, cwd, endpoint, slot, request, model, inspect(packet) {
          // The CLI can attempt fallback packets after its first rejection.
          // Refuse every one locally. A later packet can never count as a hit.
          if (blocked) throw stop;
          if (forwarded) throw new Error('Unexpected second native request.');
          key = requestKey(packet, cwd, version);
          if (observe) observe(structuredClone(packet), key);
          const cached = replies.get(id);
          if (key && cached?.key === key && !retry && epoch === turn) {
            blocked = cached;
            throw stop;
          }
          replies.delete(id);
          forwarded = true;
          return packet.original;
        } });
      } catch (error) {
        if (error !== stop || !blocked || forwarded || epoch !== turn) throw error;
      }
      if (!blocked && (!result || !forwarded)) throw new Error('No local response.');
      const text = blocked ? blocked.text : result.answer;
      const usage = blocked ? null : { input: result.input, output: result.output, cacheRead: result.cacheRead,
        cacheWrite: result.cacheWrite, extraCost: result.extraCost };
      const active = () => epoch === turn;
      return { text, reused: !!blocked, usage,
        forget() { if (active()) { epoch++; replies.delete(id); } },
        keep() {
          if (!active() || !key || !textOnly(text) || (!blocked && estimate(usage) === null)) return false;
          if (!replies.has(id) && replies.size === 16) replies.delete(replies.keys().next().value);
          replies.set(id, { key, text });
          return true;
        },
      };
    } finally { busy = false; }
  }
  return { ask, clear };
}
