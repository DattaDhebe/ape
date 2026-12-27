import { execFile, execFileSync } from 'node:child_process';
import { writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { executable } from '../runtime.mjs';
import { bridge } from '../workspace/bridge.mjs';
import { reconcile } from '../workspace/transport.mjs';
import { meter } from '../workspace/meter.mjs';
import { pinDay } from '../recovery/transport.mjs';
import { sha256 } from '../../run.mjs';
import { adaptCodex } from '../../../profiles/ollama.mjs';
import { constrain } from '../../../profiles/constrained.mjs';

const rule = 'Respect the project conventions. Keep the requested language and identifiers intact.';
const args = (agent, model) => agent === 'codex' ? [
  'exec', '--oss', '--local-provider', 'ollama', '--model', model, '--ephemeral',
  '--ignore-user-config', '--sandbox', 'read-only', '--json', '-c', 'analytics.enabled=false',
  '-c', 'features.shell_tool=false', '-c', 'features.multi_agent=false', '-c', 'features.goals=false',
  '-c', 'features.apps=false', '-c', 'web_search="disabled"', '-',
] : ['-p', '--model', model, '--output-format', 'json', '--no-session-persistence', '--tools', '',
  '--strict-mcp-config', '--setting-sources', 'project', '--permission-mode', 'dontAsk',
  '--disable-slash-commands', '--max-turns', '1'];

export function version(agent) {
  return execFileSync(executable(agent), ['--version'], { encoding: 'utf8', windowsHide: true }).trim();
}

// Both arms of each comparison use the same single-turn, text-only adapter.
// Ollama 0.40.22 honored text.format on Responses but ignored the equivalent
// Messages option. Keep every native text block in order on both paths.
function prepare(agent, packet, request, output) {
  const hash = sha256(JSON.stringify([packet.tools, packet.reasoning, packet.thinking,
    packet.output_config, packet.parallel_tool_calls, packet.text]));
  const body = { model: packet.model, stream: false, tools: [], temperature: 0, max_output_tokens: output };
  if (agent === 'codex') {
    const { instructions, input } = adaptCodex(packet).packet;
    body.instructions = instructions;
    body.input = input.map(({ id, ...message }) => message);
  } else {
    const read = part => {
      if (part.type !== 'text' || typeof part.text !== 'string') throw Error('Non-text Claude content.');
      return part.text;
    };
    pinDay(agent, packet, request);
    const blocks = m => typeof m.content === 'string' ? [m.content] : m.content.map(read);
    body.instructions = packet.system.map(read).join('\n\n');
    body.input = packet.messages.map(m => {
      if (!['user', 'system'].includes(m.role)) throw Error('Unexpected continuation.');
      return { role: m.role, type: 'message',
        content: blocks(m).map(text => ({ type: 'input_text', text })) };
    });
  }
  if (body.input.findLast(m => m.role === 'user').content.at(-1).text !== request) throw Error('Changed user request.');
  const original = JSON.stringify(body);
  for (const value of [request, rule]) {
    if (original.split(JSON.stringify(value).slice(1, -1)).length !== 2) throw Error('Missing or duplicated project text.');
  }
  pinDay('codex', body, request);
  return { body, hash, opening: sha256(JSON.stringify(body)) };
}

export async function infer(endpoint, request, limit) {
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(endpoint)) throw Error('Use a loopback endpoint.');
  const response = await fetch(endpoint + '/v1/responses', {
    method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request), signal: AbortSignal.timeout(240000),
  });
  if (!response.ok) throw Error('Local response failed. Unverified bill.');
  const bytes = Buffer.from(await response.arrayBuffer());
  const counter = meter('codex');
  counter.push(bytes);
  const usage = counter.finish();
  if (usage.output > limit || usage.input + usage.cacheRead + usage.cacheWrite + usage.output >= 12288) {
    throw Error('Model exceeded a limit.');
  }
  const data = JSON.parse(bytes);
  const content = data.output?.length === 1 && data.output[0].type === 'message' && data.output[0].content;
  const text = content?.length === 1 && content[0].type === 'output_text' ? content[0].text : null;
  return { usage, text, complete: data.status === 'completed' && usage.output < limit && typeof text === 'string' };
}

function deliver(res, agent, text, usage) {
  const { input, cacheRead, cacheWrite, output } = usage;
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  function send(type, contents) {
    res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...contents }) + '\n\n');
  }
  if (agent === 'codex') {
    const part = { type: 'output_text', text, annotations: [] };
    const item = { type: 'message', id: 'msg_local', role: 'assistant', content: [part], status: 'completed' };
    const cost = { input_tokens: input + cacheRead, output_tokens: output, total_tokens: input + cacheRead + output,
      input_tokens_details: { cached_tokens: cacheRead } };
    const response = { id: 'resp_local', object: 'response', status: 'completed', output: [item], usage: cost };
    send('response.created', { response: { ...response, status: 'in_progress', output: [], usage: null } });
    send('response.output_item.added', { output_index: 0, item: { ...item, content: [], status: 'in_progress' } });
    send('response.content_part.added', { output_index: 0, item_id: item.id, content_index: 0, part: { ...part, text: '' } });
    send('response.output_text.delta', { output_index: 0, item_id: item.id, content_index: 0, delta: text });
    send('response.output_item.done', { output_index: 0, item });
    send('response.completed', { response });
  } else {
    send('message_start', { message: { id: 'msg_local', type: 'message', role: 'assistant', content: [],
      stop_reason: null, stop_sequence: null, usage: { input_tokens: input, output_tokens: 0,
        cache_read_input_tokens: cacheRead, cache_creation_input_tokens: cacheWrite } } });
    send('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
    send('content_block_delta', { index: 0, delta: { type: 'text_delta', text } });
    send('content_block_stop', { index: 0 });
    send('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: output } });
    send('message_stop', {});
  }
  res.end();
}

function final(agent, cli, usage, value) {
  if (cli.capped || !cli.ok) return false;
  if (agent === 'codex') {
    const events = cli.stdout.trim().split(/\r?\n/).map(s => JSON.parse(s));
    if (events.at(-1)?.type !== 'turn.completed') return false;
    reconcile(agent, events.at(-1).usage, [usage]);
    const answer = events.filter(e => e.type === 'item.completed' && e.item.type === 'agent_message');
    return answer.length === 1 && answer[0].item.text.trim() === value.trim();
  }
  const r = JSON.parse(cli.stdout);
  if (!r.usage || r.subtype !== 'success' || r.is_error) return false;
  reconcile(agent, r.usage, [usage]);
  return typeof r.result === 'string' && r.result.trim() === value.trim();
}

export function session(open, { agent, request, contract, model, output, active, generate, check, charge }) {
  return open(agent, 'baseline', async ({ cwd, env }) => {
    const file = join(cwd, agent === 'codex' ? 'AGENTS.md' : 'CLAUDE.md');
    await writeFile(file, rule + '\n', { flag: 'wx' });
    const run = url => new Promise(resolve => {
      const settings = { ...env, CODEX_OSS_BASE_URL: url + '/v1', ANTHROPIC_BASE_URL: url,
        ANTHROPIC_MODEL: model, ANTHROPIC_DEFAULT_HAIKU_MODEL: model, CLAUDE_CODE_SUBAGENT_MODEL: model };
      const child = execFile(executable(agent), args(agent, model), { cwd, env: settings, windowsHide: true,
        timeout: 300000, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => resolve({ ok: !err, stdout }));
      child.stdin.on('error', () => {});
      child.stdin.end(request);
    });
    let value, status, usage;
    const cli = await bridge({ agent, model, limit: 1, run }, async ({ packet, res, reject }) => {
      const { body, hash, opening } = prepare(agent, packet, request, output);
      check(hash, opening);
      const applied = active ? constrain(body, contract, 'literal') : null;
      if (active && !applied) throw Error('Contract did not activate.');
      const reply = await generate(applied?.request ?? body);
      usage = reply.usage;
      await charge(usage);
      status = reply.complete ? 'complete' : 'limit';
      value = applied ? applied.decode(reply.text, reply.complete) : reply.text;
      if (status !== 'complete' || typeof value !== 'string' || !value.trim()) {
        if (status === 'complete') status = 'invalid';
        return reject();
      }
      deliver(res, agent, value, usage);
    });
    if (!usage || (await readFile(file, 'utf8')) !== rule + '\n') throw Error('Incomplete session.');
    if (status === 'complete' && !final(agent, cli, usage, value)) status = 'exit';
    return { status, answer: status === 'complete' ? value.trim() : '' };
  });
}
