import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { capture, markers } from './capture.mjs';
import { executable } from '../runtime.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';
import { meter } from '../workspace/meter.mjs';

const plan = JSON.parse(await readFile(new URL('../rows/plan.json', import.meta.url)));
const names = ['codex', 'claude'];
const shared = ['control', 'role', 'project', 'task', 'description', 'property', 'arguments', 'read', 'write', 'check'];
const extra = ' amber maple valley.'.repeat(24);
const fields = agent => agent === 'codex' ? shared : [...shared, 'lateSystem'];
const total = t => t.input + t.cacheRead + t.cacheWrite;

// All requests come from the synthetic capture. Never save a body, output,
// session ID, file path, home or credentials to the public record.
export function vary(agent, original, field) {
  if (!names.includes(agent) || !fields(agent).includes(field)) throw new Error('Unknown marker field.');
  const codex = agent === 'codex';
  const body = structuredClone(original);
  body[codex ? 'max_output_tokens' : 'max_tokens'] = 2;
  const messages = codex ? body.input : body.messages;
  const tool = body.tools.find(t => t.name === 'mcp__repo__read_file');
  const parts = messages.filter(m => Array.isArray(m.content)).flatMap(m => m.content);
  const outputs = codex ? messages.filter(m => m.type === 'function_call_output') :
    parts.filter(p => p.type === 'tool_result').flatMap(p => p.content);
  function add(obj, key) {
    if (typeof obj?.[key] !== 'string' || !obj[key]) throw new Error('Missing marker destination ' + field);
    obj[key] += extra;
  }
  function mark(blocks, key) {
    const found = blocks.filter(b => b[key]?.includes(markers[field]));
    if (found.length !== 1) throw new Error('Ambiguous marker ' + field);
    add(found[0], key);
  }
  switch (field) {
    case 'control': break;
    case 'role': codex ? add(body, 'instructions') : add(body.system.at(-1), 'text'); break;
    case 'lateSystem': add(messages.find(m => m.role === 'system'), 'content'); break;
    case 'project': case 'task': mark(parts, 'text'); break;
    case 'description': add(tool, 'description'); break;
    case 'property': add((tool.parameters ?? tool.input_schema).properties.path, 'description'); break;
    case 'arguments': {
      // Change only the recorded history. No generated action is executed.
      const call = (codex ? messages : parts).find(t => t.name === 'mcp__repo__write_file');
      const args = codex ? JSON.parse(call.arguments) : call.input;
      add(args, 'content');
      if (codex) call.arguments = JSON.stringify(args);
      break;
    }
    default: mark(outputs, codex ? 'output' : 'text');
  }
  const expected = field === 'control' ? 0 : 1;
  if (JSON.stringify(body).split(extra).length !== expected + 1) throw new Error('Unexpected marker count.');
  return body;
}

async function post(endpoint, path, body) {
  const response = await fetch(endpoint + path, { method: 'POST', redirect: 'error',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    signal: AbortSignal.timeout(240000) });
  if (!response.ok) throw new Error('Local render probe returned HTTP ' + response.status);
  return response;
}

async function template(endpoint) {
  const messages = ['system', 'developer', 'user', 'system', 'assistant', 'tool'].map((role, i) =>
    ({ role, content: 'APE_PROBE_' + i }));
  const response = await post(endpoint, '/api/chat', { model: plan.runtime.model,
    messages, stream: false, _debug_render_only: true, options: { num_predict: 1 } });
  const rendered = (await response.json())._debug_info?.rendered_template;
  if (typeof rendered !== 'string') throw new Error('Missing template inspection.');
  return messages.map(m => ({ role: m.role, count: rendered.split(m.content).length - 1 }));
}

export function inspect(data) {
  if (!same(data.runtime, plan.runtime) || !same(data.agents, plan.agents) ||
      !same(Object.keys(data), ['runtime', 'agents', 'template', 'rounds']) ||
      !Array.isArray(data.rounds) || data.rounds.length !== 2) throw new Error('Unknown diagnostic.');
  const roles = ['system', 'developer', 'user', 'system', 'assistant', 'tool'];
  if (!Array.isArray(data.template) || data.template.length !== roles.length ||
    data.template.some((t, i) => !same(t, { role: roles[i], count: t.count }) ||
      !Number.isSafeInteger(t.count) || t.count < 0)) throw new Error('Invalid template counts.');
  const results = {};
  for (const [i, round] of data.rounds.entries()) {
    if (!same(Object.keys(round), i ? [...names].reverse() : names)) throw new Error('Unexpected client order.');
    for (const [agent, calls] of Object.entries(round)) {
      const keys = fields(agent);
      if (!same(Object.keys(calls), i ? [...keys].reverse() : keys)) throw new Error('Unexpected marker order.');
      results[agent] ??= {};
      for (const [key, usage] of Object.entries(calls)) {
        if (!same(Object.keys(usage).sort(), ['cacheRead', 'cacheWrite', 'extraCost', 'input', 'output']) ||
            Object.values(usage).some(n => !Number.isSafeInteger(n) || n < 0) || usage.extraCost ||
            !usage.output || usage.output > 2 || !total(usage) ||
            total(usage) + usage.output >= plan.context) throw new Error('Unexpected token counters.');
        const value = total(usage);
        (results[agent][key] ??= []).push(key === 'control' ? value : value - total(calls.control));
      }
    }
  }
  return results;
}

async function collect() {
  if (process.version !== plan.node) throw new Error('Unexpected Node version.');
  const bodies = {};
  for (const agent of names) {
    const actual = execFileSync(executable(agent), ['--version'], { encoding: 'utf8', windowsHide: true }).trim();
    if (actual !== plan.agents[agent]) throw new Error('Unexpected client version.');
    bodies[agent] = (await capture(agent, plan)).at(-1);
    for (const field of fields(agent)) vary(agent, bodies[agent], field);
  }
  const data = { runtime: plan.runtime, agents: plan.agents, template: null, rounds: [] };
  for (const reverse of [false, true]) {
    const order = list => reverse ? [...list].reverse() : list;
    await withLocalServer(async endpoint => {
      if (!same(await localModel(plan.runtime.model, endpoint), plan.runtime)) throw new Error('Unexpected local model.');
      await waitForCold(endpoint);
      const counts = await template(endpoint);
      if (data.template && !same(counts, data.template)) throw new Error('Unstable local template.');
      data.template = counts;
      const round = {};
      for (const agent of order(names)) {
        const path = agent === 'codex' ? '/v1/responses' : '/v1/messages';
        const calls = round[agent] = {};
        for (const field of order(fields(agent))) {
          const response = await post(endpoint, path, vary(agent, bodies[agent], field));
          const counter = meter(agent, { ollama: true });
          for await (const part of response.body) counter.push(part);
          calls[field] = counter.finish();
          console.log(agent, field, total(calls[field]));
        }
      }
      data.rounds.push(round);
    }, { context: plan.context, warm: true });
  }
  return data;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = new URL('results.json', import.meta.url);
  const action = process.argv[2];
  if (!['collect', 'verify', 'replicate'].includes(action)) throw new Error('Use collect, verify or replicate.');
  const data = action === 'verify' ? JSON.parse(await readFile(path)) : await collect();
  console.log(inspect(data), data.template);
  if (action === 'collect') await writeFile(path, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
}
