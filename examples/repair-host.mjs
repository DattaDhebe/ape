#!/usr/bin/env node
// A single, in-memory practice project for a local stdio MCP client.
// This example accepts data only. It never opens a workspace file or runs a command.
import { createInterface } from 'node:readline';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { listingPreview } from '../profiles/listing.mjs';
import { pairedChecks } from '../profiles/paired-checks.mjs';
import { checkChanges } from '../profiles/check-changes.mjs';
import { firstFailure } from '../profiles/first-failure.mjs';
import { repairPreview } from '../profiles/repair-preview.mjs';
import { repairTurn } from '../profiles/repair-turn.mjs';

const target = 'reminders.json';
const reply = (text, isError = false) => ({ content: [{ type: 'text', text }], isError });
const rejected = () => reply('Expected reminders.json and integer settings for minutes and repeats.', true);
const path = { type: 'string', enum: [target] };
const tool = (name, description, properties) => ({ name, description,
  inputSchema: { type: 'object', properties, required: Object.keys(properties), additionalProperties: false } });
const tools = [
  tool('read_file', 'Read reminders.json from the in-memory practice project.', { path }),
  tool('write_file', 'Save the complete reminders.json object as JSON text. Only the practice copy changes.',
    { path, content: { type: 'string', maxLength: 1024 } }),
  tool('check', 'Check both reminder settings in memory.', {}),
];
const list = tool('list_files', 'List files in the in-memory practice project.', {});
const listingResult = args => valid(list, args) ? reply(target) : reply('list_files takes no arguments.', true);

function valid(definition, args) {
  return definition && args && typeof args === 'object' && !Array.isArray(args) &&
    Object.keys(args).length === definition.inputSchema.required.length &&
    definition.inputSchema.required.every(k => Object.hasOwn(args, k));
}

function project() {
  let settings = { minutes: 10, repeats: 3 };
  const read = () => JSON.stringify(settings);
  function check() {
    const passed = Number(settings.minutes === 15) + Number(settings.repeats === 3);
    return { total: 2, passed, failed: 2 - passed, cancelled: 0, skipped: 0, todo: 0 };
  }
  function run(name, args = {}, feedback) {
    if (!valid(tools.find(t => t.name === name), args)) return rejected();
    if (name === 'check') {
      const counts = check();
      feedback?.tested(counts);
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
    return reply(name === 'write_file' ? 'Saved.' : read());
  }
  const exampleCheck = () => ({ counts: check(), failedCase:
    settings.minutes !== 15 ? 1 : settings.repeats !== 3 ? 2 : null });
  const observations = (counts = check()) => ({ counts,
    publicPasses: String(Number(settings.minutes === 15)) + Number(settings.repeats === 3) });
  return { read, check, exampleCheck, observations, run };
}

export function practice(enabled, recovery = false, example = false) {
  return practiceMode(example === true ? 'example' : recovery === true ? 'reminder' : 'counts', enabled);
}

function practiceMode(mode, enabled) {
  const { read, check, exampleCheck, observations, run } = project();
  const cases = {
    approved: enabled, target, check: observations, shareExamples: enabled === true,
    publicCases: '[{"input":"minutes","expected":15},{"input":"repeats","expected":3}]',
  };
  const changes = mode === 'changes' && checkChanges(cases);
  const combined = mode === 'listing-signal';
  const feedback = changes ? { ...changes, tested: counts => changes.tested(observations(counts)) } :
    combined ? repairPreview({ ...cases, read, shareSource: enabled }) :
    mode === 'signal' ? firstFailure(cases) :
    mode === 'pair' ? pairedChecks({ approved: enabled, target, check }) :
    mode === 'example' ? repairTurn({
    mode,
    target, approved: enabled, shareExamples: true,
    examples: ['{"input":"minutes","expected":15}', '{"input":"repeats","expected":3}'],
    check: exampleCheck,
  }) : repairTurn({ mode, approved: enabled, target, check });
  async function call(name, args = {}) {
    const isList = combined && name === list.name;
    const completed = isList ? listingResult(args) : run(name, args, feedback);
    if (completed.isError || name === 'check') {
      if (combined) feedback.skip();
      return completed;
    }
    const { result } = await feedback.afterTool(name, isList ? undefined : target, completed);
    return result;
  }
  return { call, close: feedback.close };
}

export function listingPractice(enabled) {
  const { read, run } = project();
  const preview = listingPreview({ approved: enabled, target, read });
  async function call(name, args = {}) {
    const completed = name === list.name ? listingResult(args) : run(name, args);
    // Even a failed action consumes the single opening opportunity.
    return (await preview.afterTool(name, completed)).result;
  }
  return { call, close: preview.close };
}

async function serve(flag) {
  const listing = ['--listing', '--listing-manual', '--listing-signal'].includes(flag);
  const host = flag === '--listing-signal' ? practiceMode('listing-signal', true) :
    listing ? listingPractice(flag === '--listing') :
    flag === '--changes' ? practiceMode('changes', true) :
    flag === '--signal' ? practiceMode('signal', true) :
    flag === '--pair' ? practiceMode('pair', true) :
    flag === '--initial' ? practiceMode('initial', true) :
    practice(flag !== '--manual', flag === '--recover', flag === '--example');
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
      else if (method === 'tools/list') send(id, { result: { tools: listing ? [list, ...tools] : tools } });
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
  if (args.length === 1 &&
      ['--stdio', '--manual', '--initial', '--pair', '--changes', '--signal', '--recover', '--example',
        '--listing', '--listing-manual', '--listing-signal'].includes(args[0])) {
    await serve(args[0]);
  } else if (args.length === 1 && args[0] === '--preview-listing') {
    const host = listingPractice(true);
    for (const [name, input] of [
      ['list_files'], ['write_file', { path: target, content: '{"minutes":15,"repeats":3}' }],
      ['check'], ['list_files'],
    ]) console.log((await host.call(name, input)).content[0].text);
    host.close();
  } else if (!args.length || args.length === 1 &&
      ['--preview-initial', '--preview-pair', '--preview-changes', '--preview-signal', '--preview-listing-signal',
        '--preview-recovery', '--preview-example'].includes(args[0])) {
    const initial = args[0] === '--preview-initial';
    const pair = { '--preview-pair': 'pair', '--preview-changes': 'changes', '--preview-signal': 'signal',
      '--preview-listing-signal': 'listing-signal' }[args[0]];
    const recovery = args[0] === '--preview-recovery' || args[0] === '--preview-example';
    const host = pair ? practiceMode(pair, true) :
      initial ? practiceMode('initial', true) : practice(true, recovery, args[0] === '--preview-example');
    const read = pair === 'listing-signal' ? await host.call('list_files') : await host.call('read_file', { path: target });
    console.log(read.content[0].text);
    if (recovery || pair) {
      console.log('Trying 15 minutes with the wrong repeat count.');
      const wrong = await host.call('write_file', { path: target, content: '{"minutes":15,"repeats":2}' });
      console.log(wrong.content[0].text);
      console.log('Restoring the original repeat count of 3.');
    }
    const saved = await host.call('write_file', { path: target, content: '{"minutes":15,"repeats":3}' });
    console.log(saved.content[0].text);
    if (initial || pair) {
      console.log('Manual check');
      console.log((await host.call('check')).content[0].text);
    }
    host.close();
  } else {
    console.error('Usage: node examples/repair-host.mjs [--preview-initial | --preview-pair | --preview-changes | --preview-signal | --preview-recovery | --preview-example | --preview-listing | --preview-listing-signal | --stdio | --manual | --initial | --pair | --changes | --signal | --recover | --example | --listing | --listing-manual | --listing-signal]');
    process.exitCode = 2;
  }
}
