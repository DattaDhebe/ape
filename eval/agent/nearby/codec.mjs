// The model decides whether and what to edit. Ollama supports JSON
// functions. Translate a verified, full-file write to one native patch
// and keep its original function arguments for subsequent model turns.
import { resolve, relative } from 'node:path';
import { adaptCodex } from '../../../profiles/ollama.mjs';
import { sha256 } from '../../run.mjs';
import { pinDay } from '../recovery/transport.mjs';

const namespace = 'mcp__repo';
const names = ['list_files', 'read_file', 'check'];
const prefix = namespace + '__';
const write = {
  type: 'function', name: 'write_file', description: 'Replace the complete source file with the edited code. No Markdown.',
  parameters: { type: 'object', properties: {
    path: { type: 'string', description: 'Project-relative source filename.' },
    content: { type: 'string', description: 'Complete JavaScript file.' },
  }, required: ['path', 'content'], additionalProperties: false },
};
export const hint = 'Nearby test candidate with suffix .test.js on the source stem. Respect the requested scope and project rules.';
const insist = (ok, issue = 'Unexpected transport layout.') => { if (!ok) throw Error(issue); };
const content = data => typeof data === 'string' ? data :
  Array.isArray(data) && data.length === 1 && data[0]?.text;
const matches = (text, part) => text.split(JSON.stringify(part).slice(1, -1)).length - 1;
const optional = (x, allowed) => x && typeof x === 'object' && !Array.isArray(x) &&
  Object.keys(x).every(k => allowed.includes(k));

export function fullPatch(file, before, after) {
  insist(/^[a-z]+\.js$/.test(file) && [before, after].every(s => typeof s === 'string' &&
    !!s.trim() && s.length <= 16384 && s.isWellFormed() && !/[\0\r]/.test(s)), 'Invalid edit.');
  const lines = (text, sign) => text.replace(/\n$/, '').split('\n').map(s => sign + s);
  insist(before.replace(/\n$/, '') !== after.replace(/\n$/, ''), 'No change.');
  return ['*** Begin Patch', '*** Update File: ' + file, '@@',
    ...lines(before, '-'), ...lines(after, '+'), '*** End Patch'].join('\n');
}

export function codec({ agent, arm, item, guidance, model, output, cwd, authorize }) {
  const codex = agent === 'codex';
  const known = new Map(), issued = new Set(), checked = new Map();
  let turn = -1;
  const test = item.file.replace(/\.js$/, '.test.js');
  const aimed = (name, file) => typeof name === 'string' && !!name && !/[\0-\x1f]/.test(name) &&
    !name.split(/[\\/]/).includes('..') && relative(resolve(cwd, file), resolve(cwd, name)) === '';
  const initial = packet => {
    const text = JSON.stringify([packet.instructions, packet.system, packet.input, packet.messages]);
    insist(matches(text, guidance) === 1 && matches(text, item.request) === 1 &&
      !text.includes(hint), 'Unexpected initial request or rule.');
    const last = (codex ? packet.input : packet.messages).findLast(m => m.role === 'user');
    insist(last.content.at(-1).text === item.request, 'Changed request.');
  };

  function prepare(packet, index) {
    turn = index;
    if (!index) initial(packet);
    const config = [packet.tools, packet.reasoning, packet.thinking, packet.output_config, packet.parallel_tool_calls];
    let body, notes = 0;
    const checks = new Set();
    const checkIds = new Set();
    function observe(id, value) {
      if (checkIds.has(id) && checked.get(id) === index && typeof value === 'string' &&
          value.replace(/^Wall time: [\d.]+ seconds\nOutput:\n/, '').trim() === 'PASS ' + test) checks.add(id);
    }
    const note = text => {
      insist(arm === 'nearby' && index > 0 &&
        (codex ? text === hint : ['Edit', 'Write'].some(name =>
          text === 'PostToolUse:' + name + ' hook additional context: ' + hint)), 'Unexpected hook content.');
      notes++;
      return { role: 'user', content: [{ type: codex ? 'input_text' : 'text', text: hint }] };
    };
    if (codex) {
      const repo = packet.tools.find(t => t.type === 'namespace' && t.name === namespace);
      insist(repo?.tools.length === 3 && names.every(n => repo.tools.some(t => t.name === n)) &&
        packet.tools.some(t => t.name === 'apply_patch'), 'Missing native edit or repository tool.');
      const i = packet.input.findIndex(m => !['user', 'developer'].includes(m.role));
      const start = i === -1 ? packet.input.length : i;
      const front = packet.input.slice(0, start);
      // The bundled patch profile may include an application instruction
      // string separately from the initial developer messages.
      const { instructions, ...rest } = packet;
      const adapted = adaptCodex({ ...rest, input: front }).packet;
      if (instructions) adapted.instructions = instructions + '\n\n' + adapted.instructions;
      const input = [...adapted.input];
      let pending;
      for (const x of packet.input.slice(start)) {
        if (x.type === 'custom_tool_call') {
          const c = known.get(x.call_id);
          insist(c && x.name === 'apply_patch' && c.patch === x.input, 'Native patch changed.');
          input.push(c.original);
        } else if (x.type === 'function_call') {
          insist(x.namespace === namespace && names.includes(x.name));
          const { namespace: unused, ...call } = x;
          if (x.name === 'check') checkIds.add(x.call_id);
          input.push({ ...call, name: prefix + x.name });
        } else if (['function_call_output', 'custom_tool_call_output'].includes(x.type)) {
          const value = Array.isArray(x.output) && x.output.every(p => p.type === 'input_text' && typeof p.text === 'string')
            ? x.output.map(p => p.text).join('\n') : content(x.output);
          insist(typeof value === 'string', 'Expected textual tool output.');
          observe(x.call_id, value);
          input.push({ type: 'function_call_output', call_id: x.call_id, output: value });
          if (pending) {
            insist(input.at(-2)?.call_id === x.call_id && known.has(x.call_id), 'Mismatched hint.');
            input.push(pending);
            pending = undefined;
          }
        } else if (x.role === 'developer') {
          insist(!pending && known.has(input.at(-1)?.call_id), 'Unbound hint.');
          pending = { type: 'message', ...note(content(x.content)) };
        } else {
          insist(x.role !== 'system');
          input.push(x);
        }
      }
      insist(!pending, 'Missing patch result.');
      const tools = [...repo.tools.map(t => ({ ...t, name: prefix + t.name })), write];
      body = { ...adapted, input, tools, max_output_tokens: output };
    } else {
      const wanted = ['Read', 'Edit', 'Write', prefix + 'check', prefix + 'list_files'];
      insist(packet.tools.length === wanted.length && wanted.every(n => packet.tools.some(t => t.name === n)),
        'Wrong Claude tool inventory.');
      let started = false;
      const messages = packet.messages.map(m => {
        if (m.role === 'assistant') started = true;
        if (started && m.role === 'system') return note(content(m.content));
        for (const x of Array.isArray(m.content) ? m.content : []) {
          if (x.type === 'tool_use' && x.name === prefix + 'check') checkIds.add(x.id);
          if (x.type === 'tool_result' && !x.is_error) observe(x.tool_use_id, content(x.content));
        }
        return m;
      });
      body = { ...packet, messages, max_tokens: output };
    }
    body.model = model;
    body.stream = false;
    body.temperature = 0;
    delete body.stream_options;
    pinDay(agent, body, item.request);
    return { body, notes, checks, hash: sha256(JSON.stringify([...config, body.tools])) };
  }

  function decode(reply, before) {
    const edits = [], actions = [];
    let nonblank = false;
    insist(reply.model === model, 'Unexpected response model.');
    const parts = codex ? reply.output : reply.content;
    insist(Array.isArray(parts) && parts.length, 'Empty model reply.');
    for (const part of parts) {
      if (codex ? part.type === 'message' : part.type === 'text') {
        const text = codex ? part.content.map(p => p.text).join('') : part.text;
        nonblank ||= typeof text === 'string' && !!text.trim();
        continue;
      }
      insist(part.type === (codex ? 'function_call' : 'tool_use'));
      const id = codex ? part.call_id : part.id;
      insist(typeof id === 'string' && !!id && !issued.has(id));
      issued.add(id);
      actions.push(id);
      const name = part.name;
      const args = codex ? JSON.parse(part.arguments) : part.input;
      if ([prefix + 'list_files', prefix + 'check', ...(codex ? [prefix + 'read_file'] : [])].includes(name)) {
        if (name === prefix + 'check' && optional(args, ['path']) && args.path === test) {
          checked.set(id, turn + 1);
        }
        if (codex) {
          part.namespace = namespace;
          part.name = name.slice(prefix.length);
        }
      } else if (codex) {
        insist(name === 'write_file' && optional(args, ['path', 'content']) && args.path === item.file);
        const patch = fullPatch(item.file, before, args.content);
        known.set(id, { original: { ...part }, patch });
        Object.assign(part, { type: 'custom_tool_call', name: 'apply_patch', input: patch });
        delete part.arguments;
        edits.push({ id, patch });
      } else {
        const read = name === 'Read';
        insist(read || ['Edit', 'Write'].includes(name));
        insist(aimed(args.file_path, item.file) || read && aimed(args.file_path, test), 'Unexpected file.');
        if (!read) {
          insist(name === 'Edit' ? optional(args, ['file_path', 'old_string', 'new_string', 'replace_all']) &&
            typeof args.old_string === 'string' && typeof args.new_string === 'string' &&
            (args.replace_all === undefined || typeof args.replace_all === 'boolean') :
            optional(args, ['file_path', 'content']) && typeof args.content === 'string');
          edits.push({ id });
        }
      }
    }
    // No simultaneous edit and check can provide evidence about order.
    insist(actions.length || nonblank, 'Missing final reply.');
    insist(!edits.length || actions.length === 1, 'Ambiguous edit group.');
    if (codex && edits.length) authorize(edits[0].id, edits[0].patch);
    return { editing: edits.length === 1, final: !actions.length };
  }
  return { prepare, decode };
}
