// Only for disposable Git fixtures created by folders/client.mjs. The fixed
// test command accepts test data. No generated command or test script runs.
import { runSuite } from './grade.mjs';
import {
  closeSync, constants, fstatSync, ftruncateSync, lstatSync, openSync, readFileSync,
  realpathSync, writeFileSync,
} from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { createHash } from 'node:crypto';
import { replaceOnce } from '../../../profiles/snippet.mjs';

const config = process.env.APE_WORKSPACE_CONFIG;
const root = realpathSync(join(dirname(config), 'project'));
const pathField = { type: 'string', description: 'File in the current folder or a Git-root path from list_files.' };
const line = { type: 'integer', minimum: 1 };
const tool = (name, description, properties = {}, required = []) => ({
  name, description, inputSchema: { type: 'object', properties, required, additionalProperties: false },
});
const tools = [
  tool('list_files', 'List the project files.'),
  tool('search', 'Find a literal, case-sensitive string across files, with file names and line numbers.',
    { query: { type: 'string', minLength: 1 } }, ['query']),
  tool('read_file', 'Read a file or an inclusive range of lines numbered from 1.',
    { path: pathField, start: line, end: line }, ['path']),
  tool('write_file', 'Save the complete JS function or tests.json array. To edit a unique substring after a full read, supply old_text. No Markdown.',
    { path: pathField, old_text: { type: 'string', minLength: 1 }, content: { type: 'string', minLength: 1 } }, ['path', 'content']),
  tool('check', 'Run the project tests including tests.json and return the counts.'),
];

function outside(path) {
  if (!isAbsolute(path)) throw new Error();
  const target = join(realpathSync(dirname(path)), basename(path));
  const fromRoot = relative(root, target);
  if (!isAbsolute(fromRoot) && !fromRoot.startsWith('..' + sep)) throw new Error();
  return target;
}

// Open without truncating. Compare the regular file before and after opening
// so a link or substituted file cannot be overwritten as a side effect.
function regular(path, flags) {
  const before = lstatSync(path, { bigint: true });
  if (!before.isFile() || before.nlink !== 1n) throw new Error();
  const fd = openSync(path, flags);
  const after = fstatSync(fd, { bigint: true });
  if (after.isFile() && after.nlink === 1n && after.ino === before.ino && after.dev === before.dev) return fd;
  closeSync(fd);
  throw new Error();
}

function fixture(name, content) {
  let path = root;
  const parts = name.split('/');
  for (const part of parts.slice(0, -1)) {
    path = join(path, part);
    if (!lstatSync(path).isDirectory()) throw new Error();
  }
  const fd = regular(join(path, parts.at(-1)), content === undefined ? 'r' : 'r+');
  try {
    if (fstatSync(fd).size > 65536) throw new Error();
    if (content === undefined) return readFileSync(fd, 'utf8');
    ftruncateSync(fd);
    writeFileSync(fd, content, 'utf8');
  } finally {
    closeSync(fd);
  }
}

function configure() {
  const fd = regular(outside(config), 'r');
  let settings;
  try { settings = JSON.parse(readFileSync(fd, 'utf8')); } finally { closeSync(fd); }
  const { files, file, cwd, id, publicTests, log } = settings;
  if (!Array.isArray(files) || !files.length || files.length > 32 ||
      new Set(files).size !== files.length || !/^(?:packages\/[a-z]+)?$/.test(cwd)) throw new Error();
  for (const name of files) {
    if (!/^(?:packages\/[a-z]+\/)?(?:AGENTS\.md|CLAUDE\.md|[a-z]+\.js|tests\.json|README\.md)$/.test(name)) throw new Error();
    fixture(name);
  }
  const prefix = cwd ? cwd + '/' : '';
  const target = file && prefix + file;
  const tests = prefix + 'tests.json';
  if (file !== undefined && (!/^[a-z]+\.js$/.test(file) || !files.includes(target) ||
      !files.includes(tests) || !Array.isArray(publicTests))) throw new Error();
  if (outside(log) !== join(dirname(config), 'tools.jsonl')) throw new Error();
  const ledger = regular(log, constants.O_APPEND | constants.O_WRONLY);
  return { files: files.sort(), prefix, target, tests, item: { id, publicTests }, ledger, prior: new Map() };
}

const result = (text, ok = true) => ({ text, ok });
const fail = text => result(text, false);
const lines = text => text.replace(/\r?\n$/, '').split(/\r?\n/);

async function execute(settings, definition, args) {
  const { files, target, tests, prefix, prior } = settings;
  const { properties, required } = definition.inputSchema;
  if (!args || typeof args !== 'object' || Array.isArray(args) ||
      required.some(k => !Object.hasOwn(args, k)) || Object.entries(args).some(([k, v]) =>
        !Object.hasOwn(properties, k) || (properties[k].type === 'integer'
          ? !Number.isSafeInteger(v) || v < 1 : typeof v !== 'string' || !v))) {
    return fail('Invalid tool arguments.');
  }
  if (args.path !== undefined) {
    const path = args.path.replace(/^\.\//, '');
    args.path = files.includes(prefix + path) ? prefix + path : path;
    if (!files.includes(args.path)) return fail('Unknown project file.');
  }
  switch (definition.name) {
    case 'list_files': return result(files.join('\n'));
    case 'search': {
      const hits = [];
      for (const name of files) {
        for (const [i, line] of lines(fixture(name)).entries()) {
          if (line.includes(args.query)) hits.push(name + ':' + (i + 1) + ':' + line);
        }
      }
      // Empty searches are valid MCP calls but reveal no project content.
      return hits.length ? result(hits.join('\n')) : { ...result('No matches.'), empty: true };
    }
    case 'read_file': {
      const text = fixture(args.path);
      if (!args.start && !args.end) {
        prior.set(args.path, text);
        return result(text);
      }
      const start = args.start ?? 1;
      const rows = lines(text);
      if (start > rows.length || args.end < start) return fail('Invalid line range.');
      return result(rows.slice(start - 1, args.end).join('\n'));
    }
    case 'write_file': {
      const path = args.path;
      if (!target || (path !== target && path !== tests)) return fail('This file is read-only.');
      const next = Object.hasOwn(args, 'old_text') ? replaceOnce({
        snapshot: prior.get(path), current: fixture(path), oldText: args.old_text, content: args.content,
      }) : args.content;
      if (next === null) return fail('Read the current file and supply a unique exact match and a different replacement.');
      if (Buffer.byteLength(next) > (path === target ? 16384 : 32768)) return fail('File too large.');
      fixture(path, next);
      prior.delete(path);
      return result('Saved.');
    }
    case 'check': {
      if (!target) return fail('No test suite in this folder.');
      const { passed, failed } = await runSuite(settings.item, fixture(target), fixture(tests));
      return { ...result(passed + ' passed, ' + failed + ' failed.', failed === 0), passed, failed };
    }
  }
}

const response = ({ text, ok }) => ({ content: [{ type: 'text', text }], isError: !ok });

async function call(settings, params) {
  const definition = tools.find(t => t.name === params?.name);
  let answer;
  try {
    answer = definition ? await execute(settings, definition, params.arguments === undefined ? {} : params.arguments)
      : fail('Unknown tool.');
  } catch {
    writeFileSync(settings.ledger, JSON.stringify({ broken: true }) + '\n');
    throw new Error('Fixture failed.');
  }
  const tool = definition?.name ?? 'invalid';
  const output = response(answer);
  const entry = { tool, ok: answer.ok && !answer.empty,
    bytes: output.content.reduce((n, part) => n + Buffer.byteLength(part.text), 0) };
  if (answer.passed !== undefined) {
    entry.passes = answer.passed;
    entry.failed = answer.failed;
    entry.digest = createHash('sha256').update(answer.text.trim()).digest('hex');
  }
  if (entry.ok && ['read_file', 'write_file'].includes(tool)) {
    const path = params.arguments.path;
    entry.kind = path === settings.target ? 'source' : path === settings.tests ? 'tests' :
      path.startsWith('packages/') ? 'reference' : 'root';
  }
  writeFileSync(settings.ledger, JSON.stringify(entry) + '\n');
  return output;
}

function reply(id, result) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, ...result }) + '\n');
}

async function serve(settings) {
  const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
  let initialized = false;
  try {
    for await (const line of input) {
      let message;
      try { message = JSON.parse(line); } catch {
        reply(null, { error: { code: -32700, message: 'Parse error' } });
        continue;
      }
      const { jsonrpc, id, method, params } = message ?? {};
      if (jsonrpc !== '2.0' || typeof method !== 'string' ||
          (id !== undefined && typeof id !== 'string' && !Number.isSafeInteger(id))) {
        reply(null, { error: { code: -32600, message: 'Invalid request' } });
        continue;
      }
      if (id === undefined) continue;
      if (method === 'initialize' && !initialized) {
        const versions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
        const version = params?.protocolVersion;
        initialized = true;
        reply(id, { result: { protocolVersion: versions.includes(version) ? version : versions[0],
          capabilities: { tools: {} }, serverInfo: { name: 'ape-workspace', version: '1.0.0' } } });
      } else if (method === 'ping') reply(id, { result: {} });
      else if (!initialized) reply(id, { error: { code: -32600, message: 'Initialize first' } });
      else if (method === 'tools/list') reply(id, { result: { tools } });
      else if (method === 'tools/call') reply(id, { result: await call(settings, params) });
      else reply(id, { error: { code: -32601, message: 'Method not found' } });
    }
  } finally {
    closeSync(settings.ledger);
  }
}

try { await serve(configure()); } catch {
  console.error('Workspace tool server stopped.');
  process.exitCode = 1;
}
