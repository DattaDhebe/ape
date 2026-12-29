// Disposable study projects only. Keep the previous five tool definitions
// and the same fixed test runner in both setups.
import {
  closeSync, constants, fstatSync, ftruncateSync, lstatSync, openSync, readFileSync,
  realpathSync, writeFileSync,
} from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { render } from '../suite-feedback/render.mjs';
import { observedFailure } from '../../../profiles/observed-failure.mjs';
import { createHash } from 'node:crypto';
import { replaceOnce } from '../../../profiles/snippet.mjs';

const root = realpathSync(process.cwd());
const pathField = { type: 'string', description: 'Exact project-relative path from list_files.' };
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
  tool('write_file', 'Save one complete function solve, or replace a unique exact match by supplying old_text after a full read. No Markdown.',
    { path: pathField, old_text: { type: 'string', minLength: 1 }, content: { type: 'string', minLength: 1 } }, ['path', 'content']),
  tool('check', 'Run the project\'s Node.js test suite and return the results.'),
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
  const config = outside(process.env.APE_WORKSPACE_CONFIG);
  const fd = regular(config, 'r');
  let settings;
  try { settings = JSON.parse(readFileSync(fd, 'utf8')); } finally { closeSync(fd); }
  const { files, file, publicTests, extraTests, log, arm } = settings;
  if (!['baseline', 'observed'].includes(arm)) throw new Error();
  if (!Array.isArray(files) || !files.length || files.length > 128 ||
      new Set(files.map(f => f.toLowerCase())).size !== files.length) throw new Error();
  for (const name of files) {
    if (name.split('/').some(part => !/^[a-z0-9_-][a-z0-9_.-]*$/i.test(part) || part.endsWith('.') ||
        /^(con|aux|prn|nul|lpt\d|com\d)(\.|$)/i.test(part)) ||
        /^(agents|claude|gemini)\.md$/i.test(basename(name))) throw new Error();
    fixture(name);
  }
  if (file === undefined ? publicTests !== undefined || extraTests !== undefined :
    !files.includes(file) || !/\.m?js$/.test(file) || !Array.isArray(publicTests) ||
    publicTests.length !== 2 || !Array.isArray(extraTests) || extraTests.length !== 3 ||
    [...publicTests, ...extraTests].some(t => !Object.hasOwn(t, 'input') ||
      !Object.hasOwn(t, 'expected'))) throw new Error();
  const path = outside(log);
  if (path.toLowerCase() === config.toLowerCase()) throw new Error();
  let ledger;
  try { ledger = openSync(path, 'ax', 0o600); } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    ledger = regular(path, constants.O_APPEND | constants.O_WRONLY);
  }
  settings = { files: files.sort(), file, publicTests, extraTests, ledger, arm };
  if (arm !== 'baseline') {
    const revision = () => hash(fixture(file));
    settings.original = revision();
    settings.log = path;
    settings.receipt = observedFailure({
      approved: true, total: 9, revision,
      async check() {
        const report = await runSuite(settings);
        settings.automatic = report;
        return { total: 9, passed: report.passes, failed: 9 - report.passes, skipped: 0, cancelled: 0, todo: 0 };
      },
    });
  }
  return settings;
}

// These private fixtures have a single writable file. The isolated runner
// consumes only its bytes plus the fixed checks supplied at project creation.
const hash = text => createHash('sha256').update(text).digest('hex');
async function runSuite(settings) {
  const { file, publicTests, extraTests } = settings;
  try {
    return await render('baseline', fixture(file), publicTests, extraTests);
  } catch {
    writeFileSync(settings.ledger, JSON.stringify({ broken: true }) + '\n');
    throw Error('Suite failed to run.');
  }
}

const result = (text, ok = true) => ({ text, ok });
const fail = text => result(text, false);
const lines = text => text.replace(/\r?\n$/, '').split(/\r?\n/);

// The ledger is private to this server and its metered client. A report
// returned in this very batch cannot have informed the current edit.
function initialFailure(settings) {
  const fd = regular(settings.log, 'r');
  let log;
  try { log = readFileSync(fd, 'utf8'); } finally { closeSync(fd); }
  const rows = log.split('\n').filter(Boolean).map(s => JSON.parse(s));
  let turn = 0;
  for (const row of rows) {
    if (row.turn) turn = row.turn;
    if (row.tool === 'write_file') return null;
  }
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row.tool !== 'check' || !row.extra || row.via || !row.digest || row.ok) continue;
    const at = rows.slice(0,i).findLast(t => t.turn)?.turn;
    if (!at || at >= turn) continue;
    const next = rows.find(t => t.turn === at+1);
    const copies = rows.slice(rows.findIndex(t => t.turn === at)+1,rows.indexOf(next))
      .filter(t => t.tool === 'check' && t.digest === row.digest).length;
    if (copies && next?.reports?.filter(h => h === row.digest).length === copies) {
      return { complete:true, seen:true, original:settings.original,
        counts:{ total:9,passed:row.passes,failed:9-row.passes,skipped:0,cancelled:0,todo:0 } };
    }
  }
  return null;
}

async function execute(settings, definition, args) {
  if (definition.name === 'write_file' && settings.receipt && !settings.started) {
    settings.started = true;
    settings.enabled = await settings.receipt.beforeFirstWrite(initialFailure(settings));
  }
  const { files, file } = settings;
  const { properties, required } = definition.inputSchema;
  if (!args || typeof args !== 'object' || Array.isArray(args) ||
      required.some(k => !Object.hasOwn(args, k)) || Object.entries(args).some(([k, v]) =>
        !Object.hasOwn(properties, k) || (properties[k].type === 'integer'
          ? !Number.isSafeInteger(v) || v < 1 : typeof v !== 'string' || !v))) {
    return fail('Invalid tool arguments.');
  }
  if (args.path !== undefined && !files.includes(args.path)) return fail('Unknown project file.');
  switch (definition.name) {
    case 'list_files': return result(files.join('\n'));
    case 'search': {
      const hits = [];
      for (const name of files) {
        for (const [i, line] of lines(fixture(name)).entries()) {
          if (!line.includes(args.query)) continue;
          hits.push(name + ':' + (i + 1) + ':' + line);
        }
      }
      // Empty searches are valid MCP calls but reveal no project content.
      return hits.length ? result(hits.join('\n')) : { ...result('No matches.'), empty: true };
    }
    case 'read_file': {
      const text = fixture(args.path);
      if (!args.start && !args.end) {
        if (args.path === file) {
          settings.snapshot = text;
        }
        return result(text);
      }
      const start = args.start ?? 1;
      const rows = lines(text);
      if (start > rows.length || args.end < start) return fail('Invalid line range.');
      return result(rows.slice(start - 1, args.end).join('\n'));
    }
    case 'write_file': {
      if (args.path !== file) return fail('This file is read-only.');
      const next = Object.hasOwn(args, 'old_text') ? replaceOnce({
        snapshot: settings.snapshot, current: fixture(file), oldText: args.old_text, content: args.content,
      }) : args.content;
      if (next === null) return fail('Read the current file and supply a unique exact match and a different replacement.');
      if (next.length > 16384 || !/^\s*function\s+solve\s*\([\s\S]*\}\s*;?\s*$/.test(next)) {
        return fail('Supply one complete function solve without Markdown.');
      }
      fixture(file, next);
      settings.snapshot = undefined;
      if (!settings.enabled) return result('Saved.');
      settings.automatic = null;
      const line = await settings.receipt.afterSave(hash(next));
      const auto = settings.automatic;
      if (!auto?.extra || auto.ok !== !!line || fixture(file) !== next) {
        writeFileSync(settings.ledger, JSON.stringify({ broken: true }) + '\n');
        throw Error('Unverified save.');
      }
      return { ...result(line ? 'Saved.\n' + line : 'Saved.'), auto, via: 'save' };
    }
    case 'check': {
      const check = await runSuite(settings);
      return { ...result(check.text, check.ok), report: check.passes, extra: check.extra };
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
    if (definition?.name === 'check' || definition?.name === 'write_file') {
      writeFileSync(settings.ledger, JSON.stringify({ broken: true }) + '\n');
      throw new Error('Test environment failed.');
    }
    answer = fail('Project file unavailable.');
  }
  const tool = definition?.name ?? 'invalid';
  const output = response(answer);
  const text = output.content[0].text;
  const bytes = Buffer.byteLength(text);
  const entry = { tool, ok: answer.ok && !answer.empty, bytes };
  if (answer.report) Object.assign(entry, { passes: answer.report, extra: answer.extra });
  if (answer.report) entry.digest = hash(text.trim());
  writeFileSync(settings.ledger, JSON.stringify(entry) + '\n');
  if (answer.auto) {
    const { passes, extra, ok } = answer.auto;
    const hidden = answer.via === 'save' && !ok;
    const record = { tool: 'check', ok, via: answer.via, bytes: 0, extra };
    // Hidden failures never carry a digest or get credit for receipt.
    if (hidden) record.hiddenPasses = passes;
    else Object.assign(record, { passes, digest: hash(text.trim()) });
    writeFileSync(settings.ledger, JSON.stringify(record) + '\n');
  }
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
