import { createHmac, randomBytes } from 'node:crypto';

// Used by a trusted, serial local host. Never infer a provider failure from
// words in a prompt, a tool result or a model response.
const readOnly = new Set(['list_files', 'read_file', 'search']);
const limits = { codex: 'max_output_tokens', claude: 'max_tokens' };
const digest = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);

function canonical(agent, packet) {
  // Only the comparison copy loses session metadata. Keep tool names,
  // arguments, result text, all instructions and the links between events.
  const { metadata, client_metadata, prompt_cache_key, ...body } = structuredClone(packet);
  const issued = new Map(), returned = new Set(), tools = [];
  function use(id, name) {
    if (typeof id !== 'string' || !id || issued.has(id) ||
        ![...readOnly].some(tool => name === 'mcp__repo__' + tool)) throw Error();
    tools.push(name.slice('mcp__repo__'.length));
    issued.set(id, issued.size);
    return issued.get(id);
  }
  function result(id) {
    if (!issued.has(id) || returned.has(id)) throw Error();
    returned.add(id);
    return issued.get(id);
  }
  if (agent === 'claude') {
    for (const item of body.messages) {
      if (!Array.isArray(item.content)) continue;
      for (const part of item.content) {
        if (part.type === 'tool_use') {
          if (item.role !== 'assistant') throw Error();
          part.id = use(part.id, part.name);
        } else if (part.type === 'tool_result') {
          if (item.role !== 'user' || part.is_error) throw Error();
          part.tool_use_id = result(part.tool_use_id);
        }
      }
    }
  } else {
    for (const item of body.input) {
      if (item.type === 'item_reference') throw Error();
      if (['message', 'function_call', 'function_call_output'].includes(item.type)) delete item.id;
      if (item.type === 'function_call') item.call_id = use(item.call_id, item.name);
      if (item.type === 'function_call_output') item.call_id = result(item.call_id);
    }
  }
  if (returned.size !== issued.size) throw Error();
  return { body, tools };
}

// One temporary memory per approved experiment. This never changes a
// user's budget. The host must explicitly reserve the larger ceiling.
export function headroom({ approved = false, ceiling } = {}) {
  const key = randomBytes(32);
  const sign = value => createHmac('sha256', key).update(JSON.stringify(value)).digest('hex');
  const history = new Map();
  let frozen = false, enabled = approved === true && ceiling === 2048;
  const eligible = hash => history.get(hash) === 2;
  function session({ agent, client, project, runtime, arm }) {
    const collect = arm === 'learn';
    const field = limits[agent];
    let valid = enabled && Object.hasOwn(limits, agent) && typeof client === 'string' && !!client &&
      digest(project) && runtime?.model === 'qwen3:4b-instruct' && digest(runtime.digest) &&
      typeof runtime.ollama === 'string' && !!runtime.ollama &&
      ['learn', 'baseline', 'adaptive'].includes(arm) && collect !== frozen;
    let chain = valid ? sign([agent, client, project, runtime.model, runtime.digest, runtime.ollama]) : null;
    let used = false, prior = [], closed = false;
    function inspect(packet) {
      const original = { body: packet, key: null, eligible: false };
      if (!valid || !enabled || closed || collect === frozen || used) return original;
      try {
        if (packet.model !== runtime.model || packet[field] !== 768 || packet.temperature !== 0 ||
            packet.stream !== true) throw Error();
        const normalized = canonical(agent, packet);
        prior = normalized.tools;
        chain = sign([chain, normalized.body]);
        const match = frozen && prior.length > 0 && eligible(chain);
        used = match && arm === 'adaptive';
        return { body: used ? { ...packet, [field]: ceiling } : packet, key: chain, eligible: match };
      } catch {
        valid = false;
        return original;
      }
    }
    function finish({ failure, tools }) {
      if (closed) return;
      closed = true;
      if (!valid || !enabled || !collect || frozen || !prior.length) return;
      const evidence = failure === 'tool-json' && Array.isArray(tools) && tools.length === prior.length &&
        tools.every((t, i) => t.ok === true && t.tool === prior[i]);
      if (!evidence) { history.delete(chain); return; }
      if (!history.has(chain) && history.size === 32) history.delete(history.keys().next().value);
      history.set(chain, Math.min(2, (history.get(chain) ?? 0) + 1));
    }
    return Object.freeze({ inspect, finish });
  }
  return Object.freeze({
    session,
    freeze() {
      frozen = true;
      return [...history.values()].filter(n => n === 2).length;
    },
    undo() { enabled = false; history.clear(); key.fill(0); },
  });
}
