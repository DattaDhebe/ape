// Keep the original, frozen setup probe unchanged. Its Claude invocation
// disables slash commands, so use a separate rejecting endpoint for this
// check and keep the same isolated environment as withProject().
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { executable } from '../eval/agent/runtime.mjs';
import { session } from './check-setup.mjs';

export async function skillSession(cwd, home, agent, inspect, prompt, project, options) {
  if (agent === 'codex') {
    return session(cwd, home, agent, inspect, prompt, async () => {
      const config = '[projects.' + JSON.stringify(project) + ']\ntrust_level = "trusted"\n';
      await writeFile(join(home, 'config.toml'), config, { flag: 'wx' });
    });
  }
  assert.equal(agent, 'claude');
  await mkdir(home);
  let calls = 0, error;
  const prefix = '/' + randomUUID();
  const server = createServer(async (req, res) => {
    if (req.headers.origin || req.method !== 'POST' || req.url.split('?')[0] !== prefix + '/v1/messages') {
      return res.writeHead(404).end();
    }
    try {
      let body = '';
      for await (const chunk of req.setEncoding('utf8')) {
        body += chunk;
        if (body.length > 2 ** 20) throw new Error();
      }
      calls++;
      inspect(JSON.parse(body));
    } catch (e) {
      error = e instanceof assert.AssertionError ? e : new Error('Unexpected native request.');
    }
    res.writeHead(403, { 'content-type': 'application/json' });
    res.end('{"type":"error","error":{"type":"permission_error","message":"No inference in skill check"}}');
  });
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const env = { ...options.env, HOME: home, USERPROFILE: home, APPDATA: home, LOCALAPPDATA: home,
      TMP: home, TEMP: home, TMPDIR: home, CLAUDE_CONFIG_DIR: home, CLAUDE_CODE_TMPDIR: home,
      ANTHROPIC_BASE_URL: 'http://127.0.0.1:' + server.address().port + prefix };
    const args = ['-p', '--model', env.ANTHROPIC_MODEL, '--no-session-persistence', '--tools', 'Read,Edit,Skill',
      '--strict-mcp-config', '--setting-sources', 'project', '--permission-mode', 'dontAsk', '--max-turns', '1'];
    const child = spawn(executable(agent), args, { cwd, env, windowsHide: true, timeout: 45000,
      stdio: ['pipe', 'ignore', 'ignore'] });
    child.stdin.on('error', () => {});
    child.stdin.end(prompt);
    const [code] = await once(child, 'close');
    if (error) throw error;
    assert.ok(code && calls === 1, 'Claude must reach the rejecting mock exactly once.');
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
