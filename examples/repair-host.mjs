#!/usr/bin/env node
// A single, in-memory practice project for a local stdio MCP client.
// This example accepts data only. It never opens a workspace file or runs a command.
import { createInterface } from 'node:readline';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { repairTurn } from '../profiles/repair-turn.mjs';

const target = 'reminders.json';
const reply = (text, isError = false) => ({ content: [{ type: 'text', text }], isError });
const rejected = () => reply('Expected reminders.json and integer settings for minutes and repeats.', true);
const path = { type: 'string', enum: [target] };
const tools = [
  ['read_file', 'Read reminders.json from the in-memory practice project.', { path }],
  ['write_file', 'Save the complete reminders.json object as JSON text. Only the practice copy changes.',
    { path, content: { type: 'string', maxLength: 1024 } }],
  ['check', 'Check both reminder settings in memory.', {}],
].map(([name, description, properties]) => ({ name, description,
  inputSchema: { type: 'object', properties, required: Object.keys(properties), additionalProperties: false } }));

export function practice(enabled, recovery = false, example = false) {
  let settings = { minutes: 10, repeats: 3 };
  function check() {
    const passed = Number(settings.minutes === 15) + Number(settings.repeats === 3);
    return { total: 2, passed, failed: 2 - passed, cancelled: 0, skipped: 0, todo: 0 };
  }

  const feedback = example === true ? repairTurn({
    mode: 'example',
    target, approved: enabled, shareExamples: true,
    examples: ['{"input":"minutes","expected":15}', '{"input":"repeats","expected":3}'],
    check: () => ({ counts: check(), failedCase:
      settings.minutes !== 15 ? 1 : settings.repeats !== 3 ? 2 : null }),
  }) : repairTurn({ mode: recovery === true ? 'reminder' : 'counts', approved: enabled, target, check });
  async function call(name, args = {}) {
    const definition = tools.find(t => t.name === name);
    if (!definition || !args || typeof args !== 'object' || Array.isArray(args) ||
        Object.keys(args).length !== definition.inputSchema.required.length ||
        !definition.inputSchema.required.every(k => Object.hasOwn(args, k))) return rejected();
    if (name === 'check') {
      const counts = check();
      feedback.tested(counts);
      return reply(counts.passed + ' passed, ' + counts.failed + ' failed.', !!counts.failed);
    }
    if (args.path !== target) return rejected();
    if (name === 'write_file') {
      if (typeof args.content !== 'string' || args.content.length > 1024) return rejected();
      let next;
      try { next = JSON.parse(args.content); } catch { return rejected(); }
      if (!next || Object.keys(next).length !== 2 || !Number.isSafeInteger(next.minutes) ||
          !Number.isSafeInteger(next.repeats)) return rejected();
      settings = { minutes: next.minutes, repeats: next.repeats };
    }
    const completed = reply(name === 'write_file' ? 'Saved.' : JSON.stringify(settings));
    const { result } = await feedback.afterTool(name, target, completed);
    return result;
  }
  return { call, close: feedback.close };
}

async function serve(flag) {
  const host = practice(flag !== '--manual', flag === '--recover', flag === '--example');
  const versions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
  let ready = false;
  const send = (id, response) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, ...response }) + '\n');
  const error = (id, code, message) => send(id, { error: { code, message } });
  // One disposable exercise per connection. Process requests in arrival order.
  try {
    for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
      let request;
      if (line.length > 16384) { error(null, -32600, 'Request too large'); continue; }
      try { request = JSON.parse(line); } catch { error(null, -32700, 'Parse error'); continue; }
      const { jsonrpc, method, params, id } = request ?? {};
      if (jsonrpc !== '2.0' || typeof method !== 'string' ||
          id !== undefined && typeof id !== 'string' && !Number.isSafeInteger(id)) {
        error(null, -32600, 'Invalid request');
        continue;
      }
      if (id === undefined) continue;
      if (method === 'initialize' && !ready) {
        const version = params?.protocolVersion;
        ready = true;
        send(id, { result: { protocolVersion: versions.includes(version) ? version : versions[0],
          capabilities: { tools: {} }, serverInfo: { name: 'ape-practice', version: '1.0.0' } } });
      } else if (method === 'ping') send(id, { result: {} });
      else if (!ready) error(id, -32600, 'Initialize first');
      else if (method === 'tools/list') send(id, { result: { tools } });
      else if (method === 'tools/call') send(id, { result: await host.call(params?.name, params?.arguments) });
      else error(id, -32601, 'Method not found');
    }
  } finally {
    host.close();
  }
}

function mainModule() {
  if (typeof import.meta.main === 'boolean') return import.meta.main;
  // npm can launch the entry point through a symlink on older Node releases.
  try { return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href; }
  catch { return false; }
}

if (mainModule()) {
  const args = process.argv.slice(2);
  if (args.length === 1 && ['--stdio', '--manual', '--recover', '--example'].includes(args[0])) await serve(args[0]);
  else if (!args.length || args.length === 1 && ['--preview-recovery', '--preview-example'].includes(args[0])) {
    const recovery = args.length > 0;
    const host = practice(true, recovery, args[0] === '--preview-example');
    const read = await host.call('read_file', { path: target });
    console.log(read.content[0].text);
    if (recovery) {
      console.log('Trying 15 minutes with the wrong repeat count.');
      const wrong = await host.call('write_file', { path: target, content: '{"minutes":15,"repeats":2}' });
      console.log(wrong.content[0].text);
      console.log('Restoring the original repeat count of 3.');
    }
    const saved = await host.call('write_file', { path: target, content: '{"minutes":15,"repeats":3}' });
    console.log(saved.content[0].text);
    host.close();
  } else {
    console.error('Usage: node examples/repair-host.mjs [--preview-recovery | --preview-example | --stdio | --manual | --recover | --example]');
    process.exitCode = 2;
  }
}
