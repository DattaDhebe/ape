import { execFile, execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listHooks } from '../cue/list.mjs';
import { matcher } from '../../../profiles/after-edit.mjs';
import { executable } from '../runtime.mjs';

import { withFixture } from '../native/fixture.mjs';
import { guidance, names } from '../workspace/client.mjs';

// All three setups use identical, on-demand project tools.
const server = fileURLToPath(new URL('../suite-feedback/tools.mjs', import.meta.url));

function client(agent, model, cwd, config, limit) {
  const repo = { command: process.execPath, args: [server], env: { APE_WORKSPACE_CONFIG: config } };
  if (agent === 'codex') {
    const settings = [
      'analytics.enabled=false', 'features.shell_tool=false', 'features.multi_agent=false',
      'features.goals=false', 'web_search="disabled"', 'features.apps=false',
      'mcp_servers.repo.command=' + JSON.stringify(repo.command),
      'mcp_servers.repo.args=' + JSON.stringify(repo.args),
      'mcp_servers.repo.cwd=' + JSON.stringify(cwd),
      'mcp_servers.repo.env.APE_WORKSPACE_CONFIG=' + JSON.stringify(config),
      'mcp_servers.repo.required=true',
      ...names.map(name => 'mcp_servers.repo.tools.' + name + '.approval_mode="approve"'),
    ];
    return ['exec', '--oss', '--local-provider', 'ollama', '--model', model, '--ephemeral',
      '--sandbox', 'read-only', '--json', ...settings.flatMap(s => ['-c', s]), '-'];
  }
  if (agent !== 'claude') throw new Error('Unsupported client.');
  return ['-p', '--model', model, '--output-format', 'json', '--no-session-persistence', '--tools', '',
    '--strict-mcp-config', '--mcp-config', JSON.stringify({ mcpServers: { repo } }),
    '--allowedTools', ...names.map(n => 'mcp__repo__' + n), '--setting-sources', 'project',
    '--permission-mode', 'dontAsk', '--disable-slash-commands', '--max-turns', String(limit)];
}

export const withProjects = work => withFixture(open => work((options, run) => project(open, options, run)));

export const withEditFixture = work => withFixture(open => work((agent, run) =>
  open(agent, 'baseline', async fixture => {
    await configure(fixture, agent);
    return run(fixture);
  })));

const create = { flag: 'wx', mode: 0o600 };

// Only called from the disposable home created by withFixture. No changes
// to client settings, trust state or approvals on a user's machine.
async function configure({ cwd, home, root, env }, agent) {
  const source = await readFile(new URL('../../../profiles/after-edit.mjs', import.meta.url));
  const codex = agent === 'codex';
  const config = join(home, 'config.toml');
  const project = codex ? await readFile(config, 'utf8') : '';
  const script = join(root, 'after-edit.mjs').replaceAll('\\', '/');
  if (!/^(?:[a-z]:)?\/[a-z0-9_./ -]+$/i.test(script)) throw new Error('Unsupported test path.');
  await writeFile(script, source, create);
  const command = 'node --permission --allow-fs-read="' + script + '" "' + script + '"';
  const settings = JSON.stringify({ hooks: { PostToolUse: [{ matcher, hooks: [{ type: 'command', command, timeout: 5 }] }] } });
  const dir = join(cwd, codex ? '.codex' : '.claude');
  const file = join(dir, codex ? 'hooks.json' : 'settings.json');
  await mkdir(dir);
  await writeFile(file, settings, create);
  if (!codex) return;

  // Model a reviewed definition in the disposable home only. Refuse
  // additional, changed or previously approved commands.
  async function inspect(status) {
    const hooks = await listHooks(cwd, env);
    const [h] = hooks;
    if (hooks.length !== 1 || !h.enabled || h.isManaged || h.source !== 'project' ||
        h.eventName !== 'postToolUse' || h.trustStatus !== status || !h.key || !h.currentHash ||
        h.handlerType !== 'command' || h.command !== command || h.timeoutSec !== 5 || h.async ||
        relative(file, h.sourcePath) !== '' || !(await readFile(script)).equals(source) ||
        await readFile(file, 'utf8') !== settings) throw new Error('Unexpected synthetic hook.');
    return h;
  }
  const hook = await inspect('untrusted');
  const state = '[hooks.state.' + JSON.stringify(hook.key) + ']\ntrusted_hash = ' + JSON.stringify(hook.currentHash) + '\n';
  if (await readFile(config, 'utf8') !== project) throw new Error('Unexpected project configuration.');
  await writeFile(config, state, { flag: 'a' });
  const reviewed = await inspect('trusted');
  if (reviewed.key !== hook.key || reviewed.currentHash !== hook.currentHash) throw new Error('Changed hook.');
}

function project(open, { item, arm, agent }, work) {
  return open(agent, 'baseline', async fixture => {
    const { root, cwd, env } = fixture;
    const config = join(root, 'config.json');
    const log = join(root, 'tools.jsonl');
    const options = { cwd, env, windowsHide: true, stdio: 'ignore' };
    const guide = join(cwd, agent === 'codex' ? 'AGENTS.md' : 'CLAUDE.md');
    if (!['baseline', 'counts', 'optimized'].includes(arm)) throw new Error('Unknown setup.');
    const projectRules = guidance + '\n';
    await writeFile(guide, projectRules, { flag: 'wx' });
    for (const [path, text] of Object.entries(item.files)) {
      if (!/^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.[a-z0-9]+$/.test(path)) throw new Error('Invalid project path.');
      const target = resolve(cwd, path);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, text, { flag: 'wx' });
    }
    const info = join(cwd, '.git', 'info');
    await mkdir(info, { recursive: true });
    await writeFile(join(info, 'exclude'), '/.codex/hooks.json\n/.claude/settings.json\n', create);
    if (arm !== 'baseline') await configure(fixture, agent);
    // Start with the same synthetic files and a clean tree in every arm. In
    // particular, Git status must not give one client a free file listing.
    execFileSync('git', ['add', '--', '.'], options);
    execFileSync('git', ['-c', 'user.name=Example', '-c', 'user.email=sample@example.invalid',
      'commit', '--quiet', '-m', 'Initial project'], { ...options, env: { ...env,
        GIT_AUTHOR_DATE: '2026-01-01T00:00:00Z', GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z' } });
    const instructions = await readFile(guide, 'utf8');
    if (instructions !== projectRules) throw new Error('Unexpected project instructions.');
    await writeFile(config, JSON.stringify({ files: Object.keys(item.files), file: item.file,
      publicTests: item.publicTests, extraTests: item.extraTests, arm, log }), { flag: 'wx', mode: 0o600 });
    await writeFile(log, '', { flag: 'wx', mode: 0o600 });
    const run = async (url, model, limit) => {
      const settings = { ...env, CODEX_OSS_BASE_URL: url + '/v1', ANTHROPIC_BASE_URL: url,
        ANTHROPIC_MODEL: model, ANTHROPIC_DEFAULT_HAIKU_MODEL: model, CLAUDE_CODE_SUBAGENT_MODEL: model };
      const args = client(agent, model, cwd, config, limit);
      return new Promise(resolve => {
        const child = execFile(executable(agent), args, { cwd, env: settings, windowsHide: true,
          timeout: 5100000, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => resolve({ ok: !err, stdout }));
        child.stdin.on('error', () => {});
        child.stdin.end(item.request);
      });
    };
    // Mark each completed model call before releasing its tool requests.
    const result = await work(run, turn => appendFileSync(log, JSON.stringify({ turn }) + '\n'));
    if (await readFile(guide, 'utf8') !== instructions) throw new Error('Project instructions changed.');
    for (const [path, text] of Object.entries(item.files)) {
      if (path !== item.file && await readFile(resolve(cwd, path), 'utf8') !== text) throw new Error('Unexpected file edit.');
    }
    const final = item.file ? await readFile(resolve(cwd, item.file), 'utf8') : null;
    const tools = [];
    let at = 0;
    for (const line of (await readFile(log, 'utf8')).split('\n').filter(Boolean)) {
      const entry = JSON.parse(line);
      if (Object.hasOwn(entry, 'turn')) {
        if (entry.turn !== ++at) throw new Error('Turn sequence changed.');
      } else {
        if (!at) throw new Error('Tool ran before model call.');
        tools.push({ ...entry, at });
      }
    }
    if (tools.some(t => t.broken)) throw new Error('The test environment failed.');
    return { result, tools, final };
  });
}
