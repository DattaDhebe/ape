import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { freshHome, withHomeSlot } from '../../../profiles/home.mjs';
import { withFixture } from '../native/fixture.mjs';
import { executable } from '../runtime.mjs';
import { guidance, rule } from '../workspace/client.mjs';

// Match the launcher exactly. A test compares this block with the
// frozen source in route/native.mjs, which is shared by older studies.
function client(agent, home, url, model) {
  // Dedicated CLI homes keep account settings, logins and session histories out of the bridge.
  const keys = ['SystemRoot', 'WINDIR', 'PATH', 'PATHEXT', 'ComSpec', 'TEMP', 'TMP', 'LANG'];
  const env = Object.fromEntries(keys.filter(k => process.env[k]).map(k => [k, process.env[k]]));
  Object.assign(env, { HOME: home, USERPROFILE: home, APPDATA: home, LOCALAPPDATA: home,
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(home, '.gitconfig') });
  if (agent === 'codex') {
    // Fresh Codex homes may otherwise trigger background Git catalog fetches.
    // Restrict only the isolated child, leaving the project's Git config alone.
    Object.assign(env, { CODEX_HOME: home, CODEX_OSS_BASE_URL: url + '/v1',
      GIT_ALLOW_PROTOCOL: '', GIT_TERMINAL_PROMPT: '0' });
    return { env, args: ['exec', '--oss', '--local-provider', 'ollama', '--model', model, '--ephemeral',
      '--ignore-user-config', '--sandbox', 'read-only', '--json', '-c', 'analytics.enabled=false',
      '-c', 'features.shell_tool=false', '-c', 'features.multi_agent=false', '-c', 'features.goals=false',
      '-c', 'web_search="disabled"', '-'] };
  }
  if (agent !== 'claude') throw new Error('Choose codex or claude.');
  Object.assign(env, { CLAUDE_CONFIG_DIR: home, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1', DISABLE_AUTOUPDATER: '1', ANTHROPIC_AUTH_TOKEN: 'ollama',
    ANTHROPIC_BASE_URL: url, ANTHROPIC_MODEL: model, ANTHROPIC_DEFAULT_HAIKU_MODEL: model,
    CLAUDE_CODE_SUBAGENT_MODEL: model });
  return { env, args: ['-p', '--model', model, '--output-format', 'json', '--no-session-persistence',
    '--tools', '', '--strict-mcp-config', '--setting-sources', 'project', '--permission-mode', 'dontAsk',
    '--disable-slash-commands', '--max-turns', '1'] };
}

const entry = fileURLToPath(new URL('../../../ape-entry.mjs', import.meta.url));
const files = ['AGENTS.md', 'CLAUDE.md'];
export const guide = arm => arm === 'baseline' ? guidance : guidance + '\n\n' + rule;

// Hold project path and original guide bytes fixed across all blocks.
// The actual installer applies and verifies the change, then restores it.
export async function withProject(work) {
  return withFixture(open => open('claude', 'baseline', async ({ cwd, env }) => {
    const options = { cwd, env, windowsHide: true, stdio: 'pipe' };
    const gi = join(cwd, '.git', 'info');
    await mkdir(gi, { recursive: true });
    await writeFile(join(gi, 'exclude'), '/AGENTS.md\n/CLAUDE.md\n/.agent-prompt-engineer.json\n', { flag: 'wx' });
    for (const name of files) await writeFile(join(cwd, name), guidance + '\n', { flag: 'wx' });
    const setup = (...args) => execFileSync(process.execPath, [entry, 'setup', ...args], options);
    const check = async arm => {
      for (const name of files) assert.equal(await readFile(join(cwd, name), 'utf8'), guide(arm) + '\n');
      assert.equal(execFileSync('git', ['status', '--porcelain'], options).length, 0);
    };
    return work(async (agent, arm, block) => {
      assert.ok(['codex','claude'].includes(agent) && ['baseline','installed','optimized'].includes(arm));
      await check('baseline');
      if (arm !== 'baseline') {
        setup('--agent', 'both', '--yes');
        setup('--agent', 'both', '--check');
      }
      await check(arm);
      try {
        return await withHomeSlot(slot => block(async (request, callback) => {
          const stable = arm === 'optimized';
          const home = stable && agent === 'codex' ? await freshHome(slot) : await mkdtemp(join(tmpdir(), 'ape-local-'));
          try {
            const run = (url, model) => {
              const { env, args } = client(agent, home, url, model);
              // Only this local Claude process uses its own built-in setting.
              // Never edit an emitted header or apply this to a hosted model.
              assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/[\da-f-]+$/.test(url) && model === 'qwen3:4b-instruct');
              if (stable && agent === 'claude') env.CLAUDE_CODE_ATTRIBUTION_HEADER = '0';
              return new Promise(resolve => {
                const child = execFile(executable(agent), args, { cwd, env, windowsHide: true, timeout: 330000,
                  maxBuffer: 2 ** 20 }, (err, stdout) => resolve({ ok: !err, stdout }));
                child.stdin.on('error', () => {});
                child.stdin.end(request);
              });
            };
            return await callback({ run, cwd, home });
          } finally {
            await rm(home, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 });
          }
        }));
      } finally {
        await check(arm);
        if (arm !== 'baseline') setup('--undo', '--yes');
        await check('baseline');
      }
    });
  }));
}
