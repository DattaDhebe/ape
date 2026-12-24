#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { repeatedFailure } from '../profiles/repeated-failure.mjs';

const tool = { name: 'check_option', description: 'Try the obsolete Node option or show the current Node version.',
  inputSchema: { type: 'object', properties: { option: { type: 'string', enum: ['old', 'version'] } },
    required: ['option'], additionalProperties: false } };
const reply = (text, isError = false) => ({ content: [{ type: 'text', text }], isError });

// One exercise per process. The only supported actions are two constant
// Node options. Neither the project nor the client can supply a command.
export function exercise(approved) {
  const observer = repeatedFailure({ approved });
  let sequence = 0;
  function call(name, args) {
    function decline() {
      observer.reset();
      return reply('The option check was unavailable.', true);
    }
    if (name !== tool.name || !args || Object.keys(args).length !== 1 || !Object.hasOwn(args, 'option') ||
        !['old', 'version'].includes(args.option)) return decline();
    const old = args.option === 'old';
    const option = old ? '--ape-obsolete' : '--version';
    const env = process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot } : {};
    const r = spawnSync(process.execPath, [option], {
      argv0: 'node', env, windowsHide: true, encoding: 'utf8', timeout: 5000, maxBuffer: 4096,
    });
    if (r.error || r.signal || (old ? !r.status || r.stdout || !r.stderr.trim().endsWith(': bad option: --ape-obsolete') :
      r.status !== 0 || r.stderr || r.stdout.trim() !== process.version)) return decline();
    const notice = observer.observe({ sequence: ++sequence, turn: 1, revision: 0, verified: true,
      command: 'node ' + option, exit: r.status, message: r.stderr });
    // Avoid exposing the executable path in the demonstration.
    const result = old ? 'node: bad option: --ape-obsolete' : process.version;
    return reply(result + (notice ? '\n' + notice.text : ''), old);
  }
  return { call, close: observer.close };
}

export async function retryHost(args) {
  if (args.length !== 1 || !['--stdio', '--manual', '--preview'].includes(args[0])) {
    console.error('Usage: ape-retries --preview | --stdio | --manual');
    process.exitCode = 2;
    return;
  }
  const host = exercise(args[0] !== '--manual');
  const send = (id, payload) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, ...payload }) + '\n');
  const error = (id, code, message) => send(id, { error: { code, message } });
  const versions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
  let ready = false;
  try {
    if (args[0] === '--preview') {
      for (const option of ['old', 'old', 'old', 'old', 'version']) {
        console.log(host.call(tool.name, { option }).content[0].text);
      }
      return;
    }
    for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
      if (line.length > 16384) { error(null, -32600, 'Request too large'); continue; }
      let data;
      try { data = JSON.parse(line); } catch { error(null, -32700, 'Parse error'); continue; }
      const { id, method, jsonrpc, params } = data ?? {};
      if (jsonrpc !== '2.0' || typeof method !== 'string' ||
          id !== undefined && !Number.isSafeInteger(id) && typeof id !== 'string') {
        error(null, -32600, 'Invalid request');
      } else if (id === undefined) continue;
      else if (!ready && method === 'initialize') {
        ready = true;
        send(id, { result: { protocolVersion: versions.includes(params?.protocolVersion) ?
          params.protocolVersion : versions[0], capabilities: { tools: {} },
          serverInfo: { name: 'ape-retries', version: '1.0.0' } } });
      } else if (method === 'ping') send(id, { result: {} });
      else if (!ready) error(id, -32600, 'Initialize first');
      else if (method === 'tools/list') send(id, { result: { tools: [tool] } });
      else if (method === 'tools/call') send(id, { result: host.call(params?.name, params?.arguments) });
      else error(id, -32601, 'Method not found');
    }
  } finally { host.close(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  await retryHost(process.argv.slice(2));
}
