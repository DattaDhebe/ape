// Single-use stdio MCP tool for check-regression.mjs. No paths, commands
// or code are accepted from a tool caller.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const cli = fileURLToPath(new URL('../ape-entry.mjs', import.meta.url));
const read = file => readFileSync(new URL('../eval/reporter/regression/' + file, import.meta.url), 'utf8');
export const files = {
  'core.test.mjs': read('cases/en/core.mjs'),
  'extra.mjs': read('cases/en/extra.mjs'),
  'subject.mjs': read('edits/en/1.mjs'),
};
export const manifest = '{"private":true,"scripts":{"test":"node --test core.test.mjs"}}\n';
export const installed = manifest.replace('--test ', '--test --test-reporter=./ape-reporter.mjs ');

function check() {
  const cwd = process.cwd();
  assert.equal(basename(cwd), 'project');
  assert.equal(basename(dirname(cwd)), 'session');
  assert.match(basename(dirname(dirname(cwd))), /^ape-native-[a-z0-9]+$/i);
  for (const [name, text] of Object.entries({ ...files, 'package.json': installed })) {
    assert.equal(readFileSync(name, 'utf8'), text);
  }
  const env = Object.fromEntries(['SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'TMPDIR', 'LANG']
    .filter(k => process.env[k]).map(k => [k, process.env[k]]));
  const options = { env, windowsHide: true, timeout: 30000, encoding: 'utf8' };
  execFileSync(process.execPath, [cli, 'reporter', '--regression', 'extra.mjs', '--check'], options);
  const result = spawnSync(process.execPath, ['--test', '--test-reporter=./ape-reporter.mjs', 'core.test.mjs'], options);
  assert.equal(result.status, 1);
  assert.equal(result.stderr, '');
  const text = 'Exit code 1\n' + result.stdout.trim();
  writeFileSync(join(dirname(cwd), 'observed.txt'), text, { flag: 'wx', mode: 0o600 });
  return { content: [{ type: 'text', text }] };
}

async function serve() {
  const tool = { name: 'check', description: 'Run the project tests.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false } };
  let ready = false, used = false;
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    const { jsonrpc, id, method, params } = JSON.parse(line);
    if (jsonrpc !== '2.0' || id === undefined) continue;
    let result;
    if (!ready && method === 'initialize') {
      ready = true;
      result = { protocolVersion: params.protocolVersion, capabilities: { tools: {} },
        serverInfo: { name: 'ape-regression', version: '1.0.0' } };
    } else if (method === 'ping') result = {};
    else if (ready && method === 'tools/list') result = { tools: [tool] };
    else if (ready && !used && method === 'tools/call' && params?.name === tool.name &&
        JSON.stringify(params.arguments ?? {}) === '{}') {
      used = true;
      result = check();
    }
    const response = result ? { result } : { error: { code: -32601, message: 'Unavailable' } };
    console.log(JSON.stringify({ jsonrpc, id, ...response }));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await serve();
