// Local study server. The only mutable file is edited by the clients' own
// tools. Never load a generated program into this process or run a shell.
import { readFile, lstat } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { gradeRepair } from './grade.mjs';

const config = JSON.parse(await readFile(process.env.APE_WORKSPACE_CONFIG, 'utf8'));
const { file, agent, publicTests } = config;
if (!/^[a-z]+\.js$/.test(file) || !['claude', 'codex'].includes(agent) ||
    publicTests?.length !== 3) throw Error('Invalid project description.');
const test = file.replace(/\.js$/, '.test.js');
const files = [file, test];
const tool = (name, description, arg) => ({
  name, description, inputSchema: { type: 'object', additionalProperties: false,
    properties: arg ? { path: { type: 'string', description: 'Project-relative filename.' } } : {},
    required: arg ? ['path'] : [] },
});
const tools = [
  tool('list_files', 'List files in the project.'),
  ...(agent === 'codex' ? [tool('read_file', 'Read a project file.', true)] : []),
  tool('check', 'Run the tests in the specified test file against the current source.', true),
];
const result = (text, isError = false) => ({ content: [{ type: 'text', text }], isError });
async function contents(name) {
  const stat = await lstat(name);
  if (!stat.isFile() || stat.nlink !== 1 || stat.size > 65536) throw Error('Invalid fixture file.');
  return readFile(name, 'utf8');
}

async function call({ name, arguments: args = {} }) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) return result('Invalid arguments.', true);
  if (name === 'list_files' && !Object.keys(args).length) return result(files.join('\n'));
  if (Object.keys(args).length !== 1 || !files.includes(args.path)) {
    return result('Unknown project file. Use list_files for exact names.', true);
  }
  if (agent === 'codex' && name === 'read_file') return result(await contents(args.path));
  if (name !== 'check' || args.path !== test) return result('Choose a test file from list_files.', true);
  // Only public assertions are supplied. The independently held-out checks
  // stay outside the client, this process, and both tool descriptions.
  const pass = await gradeRepair(config, await contents(file), 'public');
  return result((pass ? 'PASS ' : 'FAIL ') + test, !pass);
}

const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of input) {
  const { id, method, params } = JSON.parse(line);
  if (id === undefined) continue;
  let value;
  if (method === 'initialize') value = { protocolVersion: params.protocolVersion,
    capabilities: { tools: {} }, serverInfo: { name: 'ape-fixture', version: '1.0.0' } };
  else if (method === 'tools/list') value = { tools };
  else if (method === 'tools/call') value = await call(params);
  else if (method === 'ping') value = {};
  const body = value ? { result: value } : { error: { code: -32601, message: 'Method not found' } };
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, ...body }) + '\n');
}
