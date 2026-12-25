// Local, optional compatibility check for OpenCode 2.6.7. Each process
// uses a fresh home, a standalone client and a rejecting loopback endpoint.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { withProject } from './check-setup.mjs';

const request = 'Fix the cart total so that an empty cart returns zero. Keep the existing export.';
const policy = 'Preserve project identifiers in all cart operations.';
const childPolicy = 'Keep the currency code in uppercase.';
const rule = (await readFile(new URL('../profiles/coding.md', import.meta.url), 'utf8')).trim();
const version = 'opencode v2.6.7';
const binary = process.env.APE_OPENCODE_BIN || 'opencode';
const entry = fileURLToPath(new URL('../entry.mjs', import.meta.url));

export function inspect(packets, { titled, installed, child }) {
  const coding = packets.filter(p => Array.isArray(p.tools) && p.tools.length);
  const other = packets.filter(p => !p.tools?.length);
  assert.equal(coding.length, 1, 'Expected one coding request.');
  assert.equal(other.length, titled ? 0 : 1, 'Unexpected auxiliary traffic.');
  const [main] = coding;
  const names = main.tools.map(t => t.function.name);
  for (const name of ['read', 'edit', 'write', 'shell']) assert.ok(names.includes(name), 'Missing ' + name);
  for (const packet of packets) {
    assert.ok(packet.model === 'qwen3-coder' && packet.messages.length === 2 &&
      packet.messages[0].role === 'system' && packet.messages[1].role === 'user');
    const [system, user] = packet.messages.map(m => m.content);
    assert.ok(typeof system === 'string' && typeof user === 'string');
    const copies = text => system.split(text).length - 1;
    assert.equal(user.split(request).length, 2);
    assert.equal(copies(policy), Number(packet === main));
    assert.equal(copies(childPolicy), Number(child && packet === main));
    assert.equal(copies(rule), Number(installed && packet === main));
    assert.equal(JSON.stringify(packet).split(rule).length - 1, Number(installed && packet === main));
    if (packet === main) assert.ok(user === request, 'Original request changed.');
    else assert.ok(/title/i.test(system), 'Unknown auxiliary request.');
  }
  return { main, auxiliary: other[0] };
}

function environment(base, home) {
  const env = { ...base, HOME: home, USERPROFILE: home, APPDATA: home, LOCALAPPDATA: home,
    TMPDIR: home, TEMP: home, TMP: home, XDG_CONFIG_HOME: join(home, 'config'),
    XDG_CACHE_HOME: join(home, 'cache'), XDG_DATA_HOME: join(home, 'data'), XDG_STATE_HOME: join(home, 'state'),
    APE_FIXTURE_KEY: 'mock-only', OPENCODE_DISABLE_AUTOUPDATE: '1', OPENCODE_DISABLE_MODELS_FETCH: '1',
    OPENCODE_DISABLE_TELEMETRY: '1', OPENCODE_DISABLE_DEFAULT_PLUGINS: '1' };
  for (const key in env) if (/^(?:ANTHROPIC|CLAUDE|CODEX)_/.test(key)) delete env[key];
  return env;
}

export async function checkOpenCode({ tokens = false } = {}) {
  const codec = tokens ? createRequire(import.meta.url)('js-tiktoken').getEncoding('o200k_base') : null;
  const size = packet => codec.encode(JSON.stringify(packet.messages), [], []).length;
  const pairs = [];
  await withProject(async ({ root, cwd, options }) => {
    const child = join(cwd, 'shop');
    const dir = join(root, 'version');
    await mkdir(dir);
    const cli = spawnSync(binary, ['--version'], { cwd, env: environment(options.env, dir),
      encoding: 'utf8', timeout: 20000, windowsHide: true });
    assert.ok(cli.status === 0 && cli.stdout.trim() === version, 'Expected ' + version);
    const prefix = '/' + randomUUID() + '/v1';
    let packets, invalid = false, counter = 0;
    const server = createServer(async (req, res) => {
      if (req.headers.origin || !req.url.startsWith(prefix + '/')) return res.writeHead(404).end();
      try {
        if (!packets || req.method !== 'POST' || req.url !== prefix + '/chat/completions' || packets.length >= 3) {
          throw new Error();
        }
        let body = '';
        for await (const part of req.setEncoding('utf8')) {
          body += part;
          if (body.length > 2 ** 20) throw new Error();
        }
        packets.push(JSON.parse(body));
      } catch { invalid = true; }
      res.writeHead(400, { 'content-type': 'application/json' });
      res.end('{"error":{"type":"invalid_request_error","message":"No inference"}}');
    });
    try {
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      const baseURL = 'http://127.0.0.1:' + server.address().port + prefix;
      const config = { providers: { fixture: { name: 'Local only', env: ['APE_FIXTURE_KEY'],
        package: '@opencode/ai/providers/openai-compatible', settings: { baseURL },
        models: { 'qwen3-coder': { name: 'Qwen 3 Coder' } } } } };
      await mkdir(child);
      const files = { 'opencode.jsonc': JSON.stringify(config), 'AGENTS.md': policy + '\n',
        'shop/AGENTS.md': childPolicy + '\n', 'shop/cart.js': 'export const total = xs => xs.reduce((a,b) => a+b);\n' };
      for (const [path, text] of Object.entries(files)) await writeFile(join(cwd, path), text, { flag: 'wx' });
      const setup = (...args) => {
        const r = spawnSync(process.execPath, [entry, 'setup', ...args], options);
        assert.equal(r.status, 0, 'Setup or undo failed.');
      };
      const original = async () => {
        for (const [path, text] of Object.entries(files)) assert.ok(await readFile(join(cwd, path), 'utf8') === text);
        for (const path of ['CLAUDE.md', 'GEMINI.md', '.github/copilot-instructions.md', '.agent-prompt-engineer.json']) {
          await assert.rejects(readFile(join(cwd, path)), { code: 'ENOENT' });
        }
      };
      const session = async (nested, installed, titled) => {
        const home = join(root, 'home-' + (++counter));
        await mkdir(home);
        packets = [];
        const args = ['run', '--standalone', '--model', 'fixture/qwen3-coder', '--format', 'json',
          ...(titled ? ['--title', 'Cart repair'] : []), request];
        const proc = spawn(binary, args, { env: environment(options.env, home), cwd: nested ? child : cwd,
          stdio: 'ignore', windowsHide: true, timeout: 60000 });
        const [code] = await once(proc, 'close');
        assert.ok(code === 1 && !invalid, 'Expected a provider rejection.');
        const observed = inspect(packets, { titled, installed, child: nested });
        packets = undefined;
        // One sentence in the coding role names the session's private
        // scratch directory. Keep the homes distinct and compare only
        // after substituting that exact path, without changing the wire.
        const messages = structuredClone(observed.main.messages);
        const temp = join(home, 'opencode');
        assert.equal(messages[0].content.split(temp).length, 2, 'Unexpected scratch path count.');
        messages[0].content = messages[0].content.replace(temp, '<scratch>');
        return { ...observed, messages };
      };
      let tools;
      for (const mode of ['original', 'opencode', 'all', 'undo']) {
        const installed = mode === 'opencode' || mode === 'all';
        if (installed) {
          setup('--agent', mode, '--dry-run');
          await original();
          setup('--agent', mode, '--yes', '--verify');
        }
        for (const nested of [false, true]) {
          // Reverse order in the subfolder. Compare the coding requests
          // with each other in the same directory and installation state.
          const plain = !nested && await session(false, installed, false);
          const fixed = await session(nested, installed, true);
          const auto = plain || await session(true, installed, false);
          assert.ok(isDeepStrictEqual(auto.messages, fixed.messages), 'Coding messages differ.');
          tools ??= auto.main.tools;
          assert.ok([auto, fixed].every(r => isDeepStrictEqual(tools, r.main.tools)), 'Coding tools differ.');
          const result = { mode, directory: nested ? 'shop' : 'root', installed, ordinaryCalls: 2, titledCalls: 1 };
          if (codec) Object.assign(result, { mainTokens: size(auto.main), titleTokens: size(auto.auxiliary),
            titledTokens: size(fixed.main) });
          pairs.push(result);
          console.log(result.mode, result.directory, 'matched', codec ?
            result.mainTokens + ' + ' + result.titleTokens + ' -> ' + result.titledTokens : '');
        }
        if (installed) {
          setup('--agent', mode, '--check');
          setup('--undo', '--yes');
        }
        await original();
      }
    } finally {
      server.close();
      server.closeAllConnections();
    }
  });
  return pairs;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: { tokens: { type: 'boolean' } } });
  const rows = await checkOpenCode(values);
  console.log(rows.length * 2, 'fresh starts. No inference or tool execution.');
}
