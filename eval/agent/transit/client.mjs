import { execFile, execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { executable } from '../runtime.mjs';

import { withFixture } from '../native/fixture.mjs';
import { names } from '../workspace/client.mjs';

import { paths, original, withRule } from './layout.mjs';

const installer = fileURLToPath(new URL('../../../install.mjs', import.meta.url));
const server = fileURLToPath(new URL('../library/tools.mjs', import.meta.url));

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

function project(open, { item, arm, agent }, work) {
  // The frozen fixture creates an empty project and client home. Its baseline
  // path installs no hook, in any of the three setups.
  return open(agent, 'baseline', async ({ root, cwd, env }) => {
    const config = join(root, 'config.json');
    const log = join(root, 'tools.jsonl');
    const options = { cwd, env, windowsHide: true, stdio: 'ignore' };
    const start = join(cwd, item.cwd);
    for (const path of paths) await mkdir(join(cwd, path), { recursive: true });
    const guides = ['AGENTS.md', 'CLAUDE.md'];
    for (const file of guides) await writeFile(join(cwd, file), original + '\n', { flag: 'wx' });
    const install = (...args) => execFileSync(process.execPath, [installer, 'setup', ...args],
      { ...options, stdio: ['ignore', 'ignore', 'inherit'] });
    if (arm !== 'baseline') {
      install('--agent=both', '--yes');
      install('--agent=both', '--check');
    }
    for (const file of guides) {
      const expected = arm === 'baseline' ? original : withRule;
      if (await readFile(join(cwd, file), 'utf8') !== expected + '\n') throw Error('Setup changed.');
    }
    const files = ['README.md', ...guides];
    await writeFile(join(cwd, 'README.md'), '# Passenger services\nSee the project guide for operators.\n', { flag: 'wx' });
    for (const [path, text] of Object.entries(item.files)) {
      if (!/^packages\/[a-z]+\/[A-Za-z][A-Za-z_-]*\.js$/.test(path)) throw new Error('Unexpected source name.');
      await writeFile(join(cwd, path), text, { flag: 'wx' });
      files.push(path);
    }
    // Start with the same synthetic files and a clean tree in both arms. In
    // particular, Git status must not give one client a free file listing.
    execFileSync('git', ['add', '--', '.'], options);
    execFileSync('git', ['-c', 'user.name=Example', '-c', 'user.email=sample@example.invalid',
      'commit', '--quiet', '-m', 'Initial project'], { ...options, env: { ...env,
        GIT_AUTHOR_DATE: '2026-01-01T00:00:00Z', GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z' } });
    const originalFiles = await Promise.all(files.map(path => readFile(join(cwd, path), 'utf8')));
    await writeFile(config, JSON.stringify({ files, cwd: item.cwd, id: item.id, file: item.file,
      publicTests: item.publicTests, log }), { flag: 'wx', mode: 0o600 });
    await writeFile(log, '', { flag: 'wx', mode: 0o600 });
    const run = async (url, model, limit) => {
      const settings = { ...env, CODEX_OSS_BASE_URL: url + '/v1', ANTHROPIC_BASE_URL: url,
        ANTHROPIC_MODEL: model, ANTHROPIC_DEFAULT_HAIKU_MODEL: model, CLAUDE_CODE_SUBAGENT_MODEL: model };
      const args = client(agent, model, start, config, limit);
      return new Promise(resolve => {
        const child = execFile(executable(agent), args, { cwd: start, env: settings, windowsHide: true,
          timeout: 7600000, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => resolve({ ok: !err, stdout }));
        child.stdin.on('error', () => {});
        child.stdin.end(item.request);
      });
    };
    const result = await work(run);
    for (const [i, path] of files.entries()) {
      if (item.file === path) continue;
      if (await readFile(join(cwd, path), 'utf8') !== originalFiles[i]) throw new Error('Unexpected file edit.');
    }
    const final = item.file ? await readFile(join(cwd, item.file), 'utf8') : null;
    if (arm !== 'baseline') {
      install('--undo', '--yes');
      for (const file of ['AGENTS.md', 'CLAUDE.md']) {
        if (await readFile(join(cwd, file), 'utf8') !== original + '\n') throw new Error('Undo did not restore project.');
      }
    }
    const tools = (await readFile(log, 'utf8')).split('\n').filter(Boolean).map(line => JSON.parse(line));
    if (tools.some(t => t.broken)) throw new Error('The test environment failed.');
    return { result, tools, final };
  });
}
