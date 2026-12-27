#!/usr/bin/env node
import { isUtf8 } from 'node:buffer';
import { spawn } from 'node:child_process';
import { constants } from 'node:os';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { fieldSession } from './profiles/field-lookup.mjs';
import { resolveProgram } from './proof-run.mjs';

const usage = 'Usage: ape-fields --file package.json [--file data/list.json] [--yes] [-- PROGRAM args...]';
const help = usage + '\n\n' +
  'Preview up to eight public JSON files in a trusted Git root. Add --yes to start.\n' +
  'Pipe one UTF-8 request or type one per line. In a terminal, /exit ends the session.\n' +
  'Example: Return name and version from package.json as JSON.\n' +
  'Without PROGRAM, a miss exits 1 in piped mode. With PROGRAM, each miss sends the\n' +
  'original request once to a fresh process on stdin. Use a trusted executable outside\n' +
  'the project, with trusted arguments. Shell wrappers and .cmd files are unsupported.\n' +
  'The program inherits your environment and permissions and may send data or incur charges.\n' +
  'The file list limits local answers only. Review the agent’s own access separately.';

function options(args) {
  const i = args.indexOf('--');
  if (i >= 0 && !args[i + 1]) return null;
  const { values, tokens } = parseArgs({ args: i < 0 ? args : args.slice(0, i), tokens: true,
    options: { file: { type: 'string', multiple: true }, yes: { type: 'boolean' } } });
  if (!values.file?.length || tokens.some(t => t.kind !== 'option') ||
      tokens.filter(t => t.name === 'yes').length > 1) return null;
  return { ...values, program: i < 0 ? null : args[i + 1], tail: i < 0 ? [] : args.slice(i + 2) };
}

const signalExit = name => 128 + (constants.signals[name] ?? 1);

// Never append a request to argv or reinterpret a partial response. The
// program owns both output streams and receives just this request on stdin.
function fallback(program, args, input, signal) {
  return new Promise(resolve => {
    const child = spawn(program, args, {
      shell: false, windowsHide: true, stdio: ['pipe', 'inherit', 'inherit'],
    });
    const cancel = () => child.kill('SIGKILL');
    signal.addEventListener('abort', cancel, { once: true });
    let failed = false;
    child.on('error', () => { failed = true; });
    child.stdin.on('error', () => { failed = true; });
    child.on('close', (code, reason) => {
      signal.removeEventListener('abort', cancel);
      if (failed && !signal.aborted) console.error('Could not send the full request to the program. No retry.');
      resolve(reason ? signalExit(reason) : code || Number(failed));
    });
    child.stdin.end(input);
  });
}

async function session({ file, yes, program, tail }, signal) {
  const root = process.cwd();
  let executable;
  try {
    if (program) executable = resolveProgram(root, program);
  } catch {
    console.error('Choose a trusted executable outside the project. Shell wrappers and .cmd files are unsupported.');
    return 2;
  }
  const lookup = await fieldSession(root, file);
  if (!lookup) {
    console.error('File approval failed. Check the Git root and choose visible, unlinked public JSON files up to 64 KiB each.');
    return 2;
  }
  if (!yes) {
    console.error('Preview only. No agent started.\nPublic files ' + file.join(', ') + '\n' +
      (program ? 'On a miss, send the request to ' + JSON.stringify(executable) + ' with ' + tail.length +
        ' arguments (hidden). This program has your permissions and may incur charges.' : 'Local answers only.') +
      '\nAdd --yes before any -- separator to start.');
    return 0;
  }

  const { meter } = await import('./savings/meter.mjs');
  const live = meter({ ephemeral: false });
  async function dispatch(input) {
    const request = isUtf8(input) ? input.toString('utf8') : '';
    if (!request.trim()) {
      console.error('Expected one nonempty UTF-8 request.');
      return 2;
    }
    const answer = await lookup(request);
    if (signal.aborted) return 1;
    if (answer) {
      console.error('Answered locally from ' + answer.path + '. No agent started.');
      process.stdout.write(answer.text + '\n');
      live.record('local');
      return 0;
    }
    if (!executable) {
      console.error('No exact local answer. No fallback program configured.');
      return 1;
    }
    const code = await fallback(executable, tail, input, signal);
    live.record('unknown');
    return code;
  }

  if (signal.aborted) return 1;
  if (!process.stdin.isTTY) {
    const chunks = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    return signal.aborted ? 1 : dispatch(Buffer.concat(chunks));
  }

  const terminal = createInterface({ input: process.stdin, output: process.stderr,
    terminal: !!process.stderr.isTTY, historySize: 0, crlfDelay: Infinity });
  terminal.on('SIGINT', () => process.emit('SIGINT'));
  const close = () => terminal.close();
  signal.addEventListener('abort', close, { once: true });
  console.error('One request per line. Type /exit to finish.' +
    (program ? ' Misses go to a fresh program on stdin.' : ' Local answers only.'));
  let code = 0;
  try {
    for await (const line of terminal) {
      if (signal.aborted || line === '/exit') break;
      if (line.trim()) code = await dispatch(Buffer.from(line));
    }
    return code;
  } finally {
    signal.removeEventListener('abort', close);
    terminal.close();
  }
}

async function main(args) {
  if (args.length === 1 && ['-h', '--help'].includes(args[0])) {
    console.log(help);
    return 0;
  }
  let opt;
  try { opt = options(args); } catch { /* Show usage without echoing arguments. */ }
  if (!opt) {
    console.error(usage);
    return 2;
  }
  const controller = new AbortController();
  const { signal } = controller;
  const handlers = new Map();
  for (const name of ['SIGINT', 'SIGTERM', 'SIGHUP', ...(process.platform === 'win32' ? ['SIGBREAK'] : [])]) {
    const stop = () => {
      controller.abort(signalExit(name));
      process.stdin.destroy();
    };
    handlers.set(name, stop);
    process.on(name, stop);
  }
  try {
    const code = await session(opt, signal);
    return signal.aborted ? signal.reason : code;
  } catch {
    if (signal.aborted) return signal.reason;
    console.error('Unable to complete this request. No retry.');
    return 1;
  } finally {
    for (const [name, stop] of handlers) process.off(name, stop);
  }
}

process.exitCode = await main(process.argv.slice(2));
