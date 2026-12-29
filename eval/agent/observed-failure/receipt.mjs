import { createHash } from 'node:crypto';

const digest = text => createHash('sha256').update(text.trim()).digest('hex');
const prefix = 'mcp__repo__';
const key = (turn,tool,hash) => turn + ':' + tool + ':' + hash;
const relevant = ['read_file','write_file','check'];

// Bind a response to the *issued* tool ID and its exact subsequent input.
// Do not infer chronology from identical text or a model's narrative.
// Call IDs and hashes live only in the isolated host for a single session.
export function receipts(agent) {
  if (!['codex','claude'].includes(agent)) throw Error('Unknown client.');
  const issued = new Map(), seen = new Map();
  let current = 0;

  function release(turn, stream) {
    if (turn !== current) throw Error('Wrong response turn.');
    const ids = new Map();
    for (const line of stream.toString('utf8').split(/\r?\n/)) {
      if (!line.startsWith('data:') || line.slice(5).trim() === '[DONE]') continue;
      const event = JSON.parse(line.slice(5));
      if (agent === 'codex') {
        const items = event.type === 'response.output_item.done' ? [event.item] :
          event.type === 'response.completed' ? event.response?.output ?? [] : [];
        for (const item of items) if (item?.type === 'function_call' && item.namespace === 'mcp__repo') {
          remember(item.call_id,item.name);
        }
      } else if (event.type === 'content_block_start') {
        const item = event.content_block;
        if (item?.type === 'tool_use' && item.name?.startsWith(prefix)) remember(item.id,item.name.slice(prefix.length));
      }
    }
    function remember(id,tool) {
      if (!relevant.includes(tool)) return;
      if (typeof id !== 'string' || !id.trim() || issued.has(id) || (ids.has(id) && ids.get(id) !== tool)) {
        throw Error('Ambiguous tool ID.');
      }
      ids.set(id,tool);
    }
    for (const [id,tool] of ids) issued.set(id,{ turn,tool });
  }

  function observe(body,turn) {
    if (turn !== current+1) throw Error('Skipped input turn.');
    current = turn;
    const calls = new Set(), results = new Set();
    function call(id,name) {
      const source = issued.get(id);
      if (!source) return;
      if (calls.has(id) || name !== prefix + source.tool) throw Error('Mismatched tool.');
      calls.add(id);
    }
    function returned(id,text) {
      if (!calls.has(id)) return;
      if (results.has(id)) throw Error('Duplicate tool result.');
      results.add(id);
      if (typeof text !== 'string') return;
      const { turn:at,tool } = issued.get(id);
      const normalized = agent === 'codex' ?
        text.replace(/^Wall time: \d+(?:\.\d+)? seconds\nOutput:\n/,'') : text;
      const hash = digest(normalized);
      if (seen.has(id) && seen.get(id).hash !== hash) throw Error('Tool response changed.');
      if (at+1 === turn) seen.set(id,{ at,tool,hash });
    }
    if (agent === 'codex') {
      for (const t of body.input) if (t.role === undefined) {
        if (t.type === 'function_call') call(t.call_id,t.name);
        if (t.type === 'function_call_output') returned(t.call_id,t.output);
      }
    } else {
      for (const m of body.messages) if (Array.isArray(m.content)) for (const t of m.content) {
        if (m.role === 'assistant' && t.type === 'tool_use') call(t.id,t.name);
        if (m.role === 'user' && t.type === 'tool_result') {
          const value = Array.isArray(t.content) && t.content.length === 1 && t.content[0]?.type === 'text'
            ? t.content[0].text : t.content;
          returned(t.tool_use_id,value);
        }
      }
    }
    return [...seen.values()].filter(e => e.tool === 'check' && e.at+1 === turn).map(e => e.hash);
  }

  function mark(actions) {
    const returned = new Map(), expected = new Map();
    const inc = (map, id) => map.set(id,(map.get(id) ?? 0)+1);
    const name = t => t.via === 'save' ? 'write_file' : t.tool;
    for (const t of seen.values()) inc(returned,key(t.at,t.tool,t.hash));
    for (const t of actions) if (t.digest) inc(expected,key(t.at,name(t),t.digest));
    return actions.map(({digest,...action}) => {
      if (action.tool !== 'check' || !action.passes) return action;
      const id = key(action.at,name(action),digest);
      const received = !!digest && expected.get(id) === returned.get(id);
      return { ...action, received, receivedAt:received ? action.at+1 : null };
    });
  }
  return { observe, release, mark };
}
