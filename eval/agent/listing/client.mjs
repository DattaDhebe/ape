import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { previewText } from './policy.mjs';
import { appendFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { executable } from '../runtime.mjs';

import { withFixture } from '../native/fixture.mjs';
import { guidance, names, rule } from '../workspace/client.mjs';

// Fresh native sessions with the listing host. Only the host knows
// whether to append a preview to the first tool response.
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
  return open(agent, 'baseline', async ({ root, cwd, env }) => {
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
    if (arm !== 'baseline') {
      const cli = fileURLToPath(new URL('../../../cli.mjs', import.meta.url));
      execFileSync(process.execPath, [cli, 'setup', '--agent', 'all', '--yes'], options);
      execFileSync(process.execPath, [cli, 'setup', '--agent', 'all', '--check'], options);
    }
    // Start with the same synthetic files and a clean tree in every arm. In
    // particular, Git status must not give one client a free file listing.
    execFileSync('git', ['add', '--', '.'], options);
    execFileSync('git', ['-c', 'user.name=Example', '-c', 'user.email=sample@example.invalid',
      'commit', '--quiet', '-m', 'Initial project'], { ...options, env: { ...env,
        GIT_AUTHOR_DATE: '2026-01-01T00:00:00Z', GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z' } });
    const instructions = await readFile(guide, 'utf8');
    if (instructions !== projectRules + (arm === 'baseline' ? '' : '\n' + rule + '\n')) throw new Error('Unexpected project instructions.');
    await writeFile(config, JSON.stringify({ files: Object.keys(item.files), file: item.file,
      publicTests: item.publicTests, arm, report: item.report ?? 'focus', log }), { flag: 'wx', mode: 0o600 });
    await writeFile(log, '', { flag: 'wx', mode: 0o600 });
    const run = async (url, model, limit) => {
      const settings = { ...env, CODEX_OSS_BASE_URL: url + '/v1', ANTHROPIC_BASE_URL: url,
        ANTHROPIC_MODEL: model, ANTHROPIC_DEFAULT_HAIKU_MODEL: model, CLAUDE_CODE_SUBAGENT_MODEL: model };
      const args = client(agent, model, cwd, config, limit);
      return new Promise(resolve => {
        const child = execFile(executable(agent), args, { cwd, env: settings, windowsHide: true,
          timeout: 2100000, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => resolve({ ok: !err, stdout }));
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
    const list = Object.keys(item.files).sort().join('\n');
    for (const [i, action] of tools.entries()) {
      const extra = i === 0 && arm === 'optimized' && action.tool === 'list_files' && action.ok
        ? previewText(item) : '';
      if ((action.preview ?? 0) !== Buffer.byteLength(extra) ||
          extra && action.digest !== createHash('sha256').update(list + extra).digest('hex')) {
        throw new Error('Unexpected preview content or timing.');
      }
    }
    return { result, tools, final };
  });
}
