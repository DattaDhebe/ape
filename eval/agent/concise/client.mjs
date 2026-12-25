import { execFile, execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { executable } from '../runtime.mjs';
import { conciseRole } from '../../../profiles/concise.mjs';

export const rule = 'Keep the existing project conventions. Leave unrelated files alone.';

export async function launch({ open, agent, arm, item }, work) {
  return open(agent, 'baseline', async ({ cwd, env, home }) => {
    const codex = agent === 'codex';
    const active = arm === 'optimized';
    if (!['codex', 'claude'].includes(agent) || !['optimized', 'baseline'].includes(arm)) throw Error('Unknown setup.');
    const path = join(home, 'role.md');
    if (active) await writeFile(path, conciseRole, { flag: 'wx', mode: 0o600 });
    for (const name of ['AGENTS.md', 'CLAUDE.md']) await writeFile(join(cwd, name), rule + '\n', { flag: 'wx' });
    const date = '2026-01-01T00:00:00Z';
    const git = args => execFileSync('git', args, { cwd, windowsHide: true, stdio: 'ignore',
      env: { ...env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } });
    git(['add', '--', 'AGENTS.md', 'CLAUDE.md']);
    git(['-c', 'user.name=Example', '-c', 'user.email=test@example.invalid', 'commit', '-m', 'Initial project']);
    return work((url, model, limit) => new Promise(resolve => {
      const args = codex ? ['exec', '--oss', '--local-provider', 'ollama', '--model', model,
        '--ephemeral', '--sandbox', 'read-only', '--json', '-c', 'analytics.enabled=false',
        '-c', 'web_search="disabled"', '-c', 'features.shell_tool=false', '-c', 'features.multi_agent=false',
        '-c', 'features.goals=false', '-c', 'features.apps=false', '-'] :
        ['-p', '--model', model, '--output-format', 'json', '--no-session-persistence', '--tools', '',
          '--strict-mcp-config', '--setting-sources', 'project', '--permission-mode', 'dontAsk',
          '--disable-slash-commands', '--max-turns', String(limit)];
      if (active && codex) args.splice(-1, 0, '-c', 'model_instructions_file=' + JSON.stringify(path));
      if (active && !codex) args.push('--system-prompt-file', path);
      const scoped = { ...env, CODEX_OSS_BASE_URL: url + '/v1', ANTHROPIC_BASE_URL: url,
        ANTHROPIC_MODEL: model, ANTHROPIC_DEFAULT_HAIKU_MODEL: model, CLAUDE_CODE_SUBAGENT_MODEL: model };
      const child = execFile(executable(agent), args, { cwd, env: scoped, windowsHide: true, timeout: 1250000 },
        (err, stdout) => resolve({ ok: !err, stdout }));
      child.stdin.on('error', () => {});
      child.stdin.end(item.request);
    }));
  });
}
