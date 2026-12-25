import { execFile, execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { executable } from '../runtime.mjs';

import { withFixture } from '../native/fixture.mjs';
import { names } from '../workspace/client.mjs';

import { layout, original } from './layout.mjs';

const cli = fileURLToPath(new URL('../../../cli.mjs', import.meta.url));
const server = fileURLToPath(new URL('./tools.mjs', import.meta.url));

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
  // path installs no hook, including in the two arms tested here.
  return open(agent, 'baseline', async ({ root, cwd, env }) => {
    const config = join(root, 'config.json');
    const log = join(root, 'tools.jsonl');
    const options = { cwd, env, windowsHide: true, stdio: 'ignore' };
    const start = join(cwd, item.cwd);
    const prefix = item.cwd ? item.cwd + '/' : '';
    const { sections } = layout(agent);
    for (const { path } of sections) await mkdir(join(cwd, path), { recursive: true });
    for (const file of ['AGENTS.md', 'CLAUDE.md']) await writeFile(join(cwd, file), original, { flag: 'wx' });
    const install = flag => execFileSync(process.execPath, [cli, 'scope', '--agent', 'both', flag], options);
    if (arm === 'optimized') {
      install('--yes');
      install('--check');
    } else if (arm !== 'baseline') throw new Error('Unknown layout.');
    const files = ['README.md', 'AGENTS.md', 'CLAUDE.md'];
    await writeFile(join(cwd, 'README.md'), '# Juniper Yard\nSee project guides for package details.\n', { flag: 'wx' });
    if (arm === 'optimized') for (const { path } of sections) {
      files.push(path + '/AGENTS.md', path + '/CLAUDE.md');
    }
    if (item.file) {
      if (!/^[a-z]+\.js$/.test(item.file)) throw new Error('Unexpected source name.');
      await writeFile(join(start, item.file), item.original, { flag: 'wx' });
      await writeFile(join(start, 'tests.json'), '[]\n', { flag: 'wx' });
      files.push(prefix + item.file, prefix + 'tests.json');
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
    // Mark each completed model call before releasing its tool requests.
    const result = await work(run, turn => appendFileSync(log, JSON.stringify({ turn }) + '\n'));
    for (const [i, path] of files.entries()) {
      if (item.file && (path === prefix + item.file || path === prefix + 'tests.json')) continue;
      if (await readFile(join(cwd, path), 'utf8') !== originalFiles[i]) throw new Error('Unexpected file edit.');
    }
    const final = item.file ? JSON.stringify({
      source: await readFile(join(start, item.file), 'utf8'), tests: await readFile(join(start, 'tests.json'), 'utf8'),
    }) : null;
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
