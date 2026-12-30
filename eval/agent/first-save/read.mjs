import { relative, resolve } from 'node:path';
import { editorMap } from '../../../profiles/editor-map.mjs';

// Track only calls accepted by the native adapter. An argument, a partial
// read or a matching string elsewhere in the conversation is insufficient.
export function reads({ agent, cwd, item, enabled }) {
  const codex = agent === 'codex';
  const source = item.file, test = source.replace(/\.js$/, '.test.js');
  const singleSibling = /^[a-z]+\.js$/.test(source) && Object.keys(item.files).length === 2 &&
    [source, test].every(k => typeof item.files[k] === 'string' && item.files[k].trim());
  const issued = new Map();
  let target, note;
  const state = { sourceRead: 0, testRead: 0, cue: 0 };

  function observe(reply, index) {
    for (const part of codex ? reply.output : reply.content) {
      if (part.name !== (codex ? 'mcp__repo__read_file' : 'Read')) continue;
      const arg = codex ? JSON.parse(part.arguments).path : part.input.file_path;
      if (typeof arg !== 'string' || !arg || /[\x00-\x1f]/.test(arg) || arg.split(/[\\/]/).includes('..')) continue;
      const file = [source, test].find(k => codex ? k === arg : !relative(resolve(cwd, k), resolve(cwd, arg)));
      if (file) issued.set(codex ? part.call_id : part.id, { file, due: index + 1 });
    }
  }

  function apply(body, index, current, changed) {
    const results = codex ? body.input.filter(p => p.type === 'function_call_output') :
      body.messages.flatMap(m => m.role === 'user' && Array.isArray(m.content) ?
        m.content.filter(p => p.type === 'tool_result' && !p.is_error) : []);
    const key = codex ? 'output' : 'content';
    const seen = new Set();
    for (const part of results) {
      const id = codex ? part.call_id : part.tool_use_id;
      if (seen.has(id) || typeof part[key] !== 'string') continue;
      seen.add(id);
      const call = issued.get(id);
      if (!call || call.due !== index && id !== target) continue;
      const isSource = call.file === source;
      const expected = (id === target || !isSource ? item.files[call.file] : current).replaceAll('\r\n', '\n');
      const text = part[key].replaceAll('\r\n', '\n');
      const matches = codex ? text.replace(/^Wall time: [\d.]+ seconds\nOutput:\n/, '').trimEnd() === expected.trimEnd() :
        text === expected.split('\n').map((s, i) => (i + 1) + '\t' + s).join('\n');
      if (!matches) continue;
      if (isSource && !state.sourceRead) {
        state.sourceRead = index + 1;
        if (enabled && current === item.files[source]) {
          note = editorMap({ agent, names: body.tools.map(t => t.name), fullSource: true, singleSibling, changed });
          if (note) {
            target = id;
            state.cue = index + 1;
          }
        }
      } else if (!isSource && !state.testRead) state.testRead = index + 1;
      // Start from a fresh copy of the client's actual packet on every call.
      // Only the original bound result receives the same fixed suffix.
      if (id === target) part[key] += '\n\n' + note;
    }
    return { ...state };
  }

  return { observe, apply };
}
