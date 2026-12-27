// Synthetic local protocol check. No model access, saved answers or user data.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { withProjects } from '../grounded/client.mjs';
import { bridge } from '../workspace/bridge.mjs';
import { meter } from '../workspace/meter.mjs';
import { reconcile } from '../workspace/transport.mjs';
import { inputDigest } from '../steady/stability.mjs';
import { executable } from '../runtime.mjs';
import { whileBuffered } from './wait.mjs';

const agent = 'claude';
const item = { request: 'Read the project list and return only its file name.', files: { 'note.txt': 'Sample.' } };
const model = 'qwen3:4b-instruct';
const keys = ['input_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens', 'output_tokens'];
const stop = { t: 'tool_use', m: 'max_tokens', e: 'end_turn' };

export function scripted(kind, index, provisional = true) {
  const tool = kind === 't';
  const input = 77 + index * 10;
  const output = kind === 'm' ? 2048 : index + 10;
  const cached = index * 130;
  const counts = { input_tokens: input, cache_read_input_tokens: cached, cache_creation_input_tokens: 0 };
  const events = [];
  const send = (type, rest) => events.push('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...rest }) + '\n\n');
  send('message_start', { message: { id: 'msg_' + index, type: 'message', role: 'assistant',
    model, content: [], stop_reason: null, stop_sequence: null,
    usage: { ...(provisional ? { input_tokens: 1234 + index } : counts), output_tokens: 0 } } });
  send('content_block_start', { index: 0, content_block: tool ? {
    type: 'tool_use', id: 'toolu_' + index, name: 'mcp__repo__list_files', input: {},
  } : { type: 'text', text: '' } });
  send('content_block_delta', { index: 0, delta: tool ? { type: 'input_json_delta', partial_json: '{}' } :
    { type: 'text_delta', text: kind === 'm' ? 'partial output' : 'note.txt' } });
  send('content_block_stop', { index: 0 });
  send('message_delta', { delta: { stop_reason: stop[kind], stop_sequence: null },
    usage: { ...counts, output_tokens: output } });
  send('message_stop', {});
  const bytes = Buffer.from(events.join(''));
  const counter = meter(agent, { ollama: true });
  counter.push(bytes);
  return { bytes, charge: counter.finish() };
}

export async function probe(open, sequence, provisional = true, delay = 0, keepAlive = false) {
  const calls = [], close = [], seen = new Set();
  let replay = false;
  const { result } = await open({ agent, arm: 'baseline', item }, (run, markTurn) => bridge({
    agent, model, limit: 8, run,
  }, async ({ packet, index, res, reject }) => {
    const key = inputDigest(agent, packet);
    if (seen.has(key) || index !== calls.length) {
      replay = true;
      return reject();
    }
    seen.add(key);
    if (index >= sequence.length) return reject();
    const { bytes, charge } = scripted(sequence[index], index, provisional);
    res.on('close', () => { if (!res.writableFinished) close.push(index + 1); });
    if (delay && index === 1) {
      const wait = () => new Promise(resolve => setTimeout(resolve, delay));
      if (keepAlive) await whileBuffered(res, wait);
      else await wait();
    }
    calls.push(charge);
    markTurn(calls.length);
    if (!res.headersSent) res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(bytes);
  }));
  const sum = ['input', 'cacheRead', 'cacheWrite', 'output'].map(k => calls.reduce((n, c) => n + c[k], 0));
  let usage, complete = false;
  try {
    const r = JSON.parse(result.stdout);
    usage = r.usage;
    complete = result.ok && r.subtype === 'success' && !r.is_error && r.result === 'note.txt';
  } catch { /* No parsable client result. */ }
  let matches = false;
  try { reconcile(agent, usage, calls); matches = true; } catch { /* Record numeric disagreement only. */ }
  return { sequence, provisional, delay, keepAlive, replies: calls.length, requests: result.count, replay, close,
    complete, matches, sum, cli: keys.map(k => Number.isSafeInteger(usage?.[k]) ? usage[k] : null) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const version = execFileSync(executable(agent), ['--version'], { encoding: 'utf8', windowsHide: true }).trim();
  if (version !== '2.1.351 (Claude Code)') throw Error('Unexpected CLI version.');
  const scenarios = ['te', 'me', 'tme', 'ttttmme', 'ttttttme'];
  const delayed = process.argv[2] === 'delayed';
  if (process.argv[2] && !delayed) throw Error('Use delayed or omit the argument.');
  const trials = [];
  await withProjects(async open => {
    for (const sequence of scenarios) trials.push(await probe(open, sequence));
    if (delayed) {
      for (const keep of [false, true]) trials.push(await probe(open, 'tme', true, 320000, keep));
    }
  });
  console.log(JSON.stringify({ version, trials }, null, 2));
}
