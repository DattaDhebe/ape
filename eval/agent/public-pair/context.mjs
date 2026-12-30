import { publicPair } from '../../../profiles/public-pair.mjs';

// Supply exactly the two public records. Hidden tests, requests, current
// outputs and reference functions never enter the example formatter.
export function register({file,files,publicTests},shareExamples) {
  return publicPair({approved:true,shareExamples,target:file,source:files[file],
    publicCases:JSON.stringify(publicTests.map(({input,expected}) => ({input,expected})))});
}

const read = 'mcp__repo__read_file';
const harmless = new Set(['mcp__repo__list_files','mcp__repo__search']);
function events(agent,body) {
  const events = [];
  if (agent === 'codex') {
    for (const t of body.input) if (t.role === undefined) {
      if (t.type === 'function_call') events.push({id:t.call_id,name:t.name,args:t.arguments});
      if (t.type === 'function_call_output') events.push({id:t.call_id,node:t,key:'output'});
    }
  } else if (agent === 'claude') {
    for (const m of body.messages) if (Array.isArray(m.content)) for (const t of m.content) {
      if (m.role === 'assistant' && t.type === 'tool_use') events.push({id:t.id,name:t.name,args:t.input});
      if (m.role === 'user' && t.type === 'tool_result') {
        const single = Array.isArray(t.content) && t.content.length === 1 && t.content[0]?.type === 'text';
        events.push({id:t.tool_use_id,error:t.is_error,node:single ? t.content[0] : t,key:single ? 'text' : 'content'});
      }
    }
  }
  return events;
}

// Process only parsed local client requests on one serialized connection.
// Every tool event prior to the chosen read must have its own response.
// Keep the attachment in its original position on subsequent full-history
// calls. Never append to the user message or overwrite the source text.
export function context(agent,pair) {
  let chosen, closed = !pair;
  const skip = original => { closed = true; return {body:original,attached:false}; };
  return function apply(original) {
    if (closed) return {body:original,attached:false};
    try {
      const body = structuredClone(original);
      const history = events(agent,body);
      const all = new Set();
      for (let n = 0; n < history.length; n+=2) {
        const {id,name,args} = history[n];
        const next = history[n+1];
        if (typeof id !== 'string' || !id || all.has(id) || !next?.node || id !== next.id) return skip(original);
        all.add(id);
        if (harmless.has(name)) continue;
        if (name !== read || next.error || (chosen ? chosen !== id : n+2 !== history.length) ||
            history.slice(n+2).some(t => t.id === id)) return skip(original);
        const query = typeof args === 'string' ? JSON.parse(args) : args;
        if (!query || typeof query.path !== 'string' || Object.keys(query).length !== 1) return skip(original);
        const {node,key} = next;
        const value = node[key];
        if (typeof value !== 'string') return skip(original);
        const header = agent === 'codex' ? value.match(/^Wall time: \d+(?:\.\d+)? seconds\nOutput:\n/)?.[0] ?? '' : '';
        const text = pair.render(query.path,value.slice(header.length));
        if (!text) return skip(original);
        chosen = id;
        node[key] = header + text;
        return {body,attached:true};
      }
      if (chosen) return skip(original);
      return {body:original,attached:false};
    } catch { return skip(original); }
  };
}
