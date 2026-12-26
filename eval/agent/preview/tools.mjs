// Study-only server derived from the pinned signal/tools.mjs. All
// setups offer exactly the same edit operations on disposable fixtures.
// Never point this server at real projects or externally supplied code.
import {
  closeSync, constants, fstatSync, ftruncateSync, lstatSync, openSync, readFileSync,
  realpathSync, writeFileSync,
} from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { render } from '../suite/render.mjs';
import { repairPreview } from '../../../profiles/repair-preview.mjs';
import { fromSuite, approvedCases } from '../changes/cases.mjs';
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
  const { files, file, publicTests, log, arm, report } = settings;
  if (!['baseline', 'read', 'optimized'].includes(arm) || !['focus', 'green', 'mixed'].includes(report)) throw new Error();
  if (!Array.isArray(files) || !files.length || files.length > 128 ||
      new Set(files.map(f => f.toLowerCase())).size !== files.length) throw new Error();
  for (const name of files) {
    if (name.split('/').some(part => !/^[a-z0-9_-][a-z0-9_.-]*$/i.test(part) || part.endsWith('.') ||
        /^(con|aux|prn|nul|lpt\d|com\d)(\.|$)/i.test(part)) ||
        /^(agents|claude|gemini)\.md$/i.test(basename(name))) throw new Error();
    fixture(name);
  }
  if (file === undefined ? publicTests !== undefined :
    !files.includes(file) || !/\.m?js$/.test(file) || !Array.isArray(publicTests) ||
    ![1, 2].includes(publicTests.length) || publicTests.some(t => !Object.hasOwn(t, 'input') ||
      !Object.hasOwn(t, 'expected'))) throw new Error();
  const path = outside(log);
  if (path.toLowerCase() === config.toLowerCase()) throw new Error();
  let ledger;
  try { ledger = openSync(path, 'ax', 0o600); } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    ledger = regular(path, constants.O_APPEND | constants.O_WRONLY);
  }
  settings = { files: files.sort(), file, publicTests, ledger, report, arm };
  // The fixture host authorizes up to two checks for its single writable file.
  // The default test command is fixed before the agent can take any action.
  settings.feedback = repairPreview({
    shareSource: arm === 'optimized',
    read: () => fixture(file),
    shareExamples: arm !== 'baseline',
    publicCases: file ? approvedCases(publicTests) : undefined,
    target: file,
    approved: arm !== 'baseline' && file !== undefined,
    async check() {
      const run = fromSuite(await render(report, fixture(file), publicTests));
      settings.run = run;
      return run;
    },
  });
  return settings;
}

const result = (text, ok = true) => ({ text, ok });
const fail = text => result(text, false);
const lines = text => text.replace(/\r?\n$/, '').split(/\r?\n/);

async function delivered(settings, path, via, text) {
  if (path !== settings.file) return result(text);
  const event = { read: 'read_file', save: 'write_file', list: 'list_files' }[via];
  const delivered = await settings.feedback.afterTool(event, path, response(result(text)));
  const required = settings.arm !== 'baseline' && (via === 'save' ? !settings.saved : !settings.started);
  if (via === 'save') settings.saved = true;
  settings.started = true;
  if (delivered.attached !== required) {
    writeFileSync(settings.ledger, JSON.stringify({ broken: true }) + '\n');
    throw new Error('Unexpected attached check.');
  }
  const output = result(delivered.result.content[0].text);
  if (via === 'read') output.target = true;
  if (via === 'list' && delivered.attached) settings.snapshot = fixture(path);
  if (delivered.attached) {
    const { counts: { passed, failed }, publicPasses } = settings.run;
    output.attached = { tool: 'check', via, ok: !failed, passes: passed, publicPasses,
      bytes: Buffer.byteLength(output.text) - Buffer.byteLength(text) };
  }
  return output;
}

async function execute(settings, definition, args) {
  const { files, file, publicTests } = settings;
  const { properties, required } = definition.inputSchema;
  if (!args || typeof args !== 'object' || Array.isArray(args) ||
      required.some(k => !Object.hasOwn(args, k)) || Object.entries(args).some(([k, v]) =>
        !Object.hasOwn(properties, k) || (properties[k].type === 'integer'
          ? !Number.isSafeInteger(v) || v < 1 : typeof v !== 'string' || !v))) {
    return fail('Invalid tool arguments.');
  }
  if (args.path !== undefined && !files.includes(args.path)) return fail('Unknown project file.');
  switch (definition.name) {
    case 'list_files': {
      const text = files.join('\n');
      return settings.preview ? delivered(settings, file, 'list', text) : result(text);
    }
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
        if (args.path === file) settings.snapshot = text;
        return delivered(settings, args.path, 'read', text);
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
      return delivered(settings, file, 'save', 'Saved.');
    }
    case 'check': {
      const pair = await render(settings.report, file ? fixture(file) : undefined, publicTests);
      settings.feedback.tested(file ? fromSuite(pair) : undefined);
      settings.started = true;
      return { ...result(pair.baseline, pair.ok), report: pair.removed };
    }
  }
}

const response = ({ text, ok }) => ({ content: [{ type: 'text', text }], isError: !ok });

async function call(settings, params) {
  const definition = tools.find(t => t.name === params?.name);
  settings.preview = !settings.attempted && settings.arm === 'optimized' &&
    !!settings.file && definition?.name === 'list_files';
  settings.attempted = true;
  if (!settings.preview) settings.feedback.skip();
  let answer;
  try {
    answer = definition ? await execute(settings, definition, params.arguments === undefined ? {} : params.arguments)
      : fail('Unknown tool.');
  } catch {
    if (definition?.name === 'check') {
      writeFileSync(settings.ledger, JSON.stringify({ broken: true }) + '\n');
      throw new Error('Test environment failed.');
    }
    answer = fail('Project file unavailable.');
  }
  if (settings.preview && answer.ok && !answer.attached) {
    writeFileSync(settings.ledger, JSON.stringify({ broken: true }) + '\n');
    throw new Error('Missing first listing report.');
  }
  const tool = definition?.name ?? 'invalid';
  const output = response(answer);
  const entry = { tool, ok: answer.ok && !answer.empty,
    bytes: output.content.reduce((n, part) => n + Buffer.byteLength(part.text), 0) };
  if (answer.report) {
    entry.passes = answer.report;
    entry.digest = createHash('sha256').update(answer.text.trim()).digest('hex');
  }
  if (answer.target) entry.target = true;
  if (answer.attached) {
    entry.bytes -= answer.attached.bytes;
    const digest = createHash('sha256').update(answer.text.trim()).digest('hex');
    writeFileSync(settings.ledger, JSON.stringify(entry) + '\n' +
      JSON.stringify({ ...answer.attached, digest }) + '\n');
  } else writeFileSync(settings.ledger, JSON.stringify(entry) + '\n');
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
    settings.feedback.close();
    closeSync(settings.ledger);
  }
}

try { await serve(configure()); } catch {
  console.error('Workspace tool server stopped.');
  process.exitCode = 1;
}
