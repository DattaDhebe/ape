// Native clients and project setup match ../finish. The tool server uses
// its ordinary manual path in both arms. Only the host can end a turn early.
import { finishOnSave } from '../../../profiles/finish-save.mjs';
import { matchingSave } from './match.mjs';
import { gradeCode } from '../code-grade.mjs';
import { execFile, execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256 } from '../../run.mjs';
import { fromSuite } from '../changes/cases.mjs';
import { render } from '../suite/render.mjs';
import { executable } from '../runtime.mjs';

import { withFixture } from '../native/fixture.mjs';
import { guidance, names } from '../workspace/client.mjs';

const server = fileURLToPath(new URL('../boundary/tools.mjs', import.meta.url));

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
  // path installs no hook, in either arm.
  return open(agent, 'baseline', async ({ root, cwd, env }) => {
    const config = join(root, 'config.json');
    const log = join(root, 'tools.jsonl');
    const options = { cwd, env, windowsHide: true, stdio: 'ignore' };
    const guide = join(cwd, agent === 'codex' ? 'AGENTS.md' : 'CLAUDE.md');
    if (!['baseline', 'optimized'].includes(arm)) throw new Error('Unknown setup.');
    const projectRules = guidance + '\n';
    await writeFile(guide, projectRules, { flag: 'wx' });
    for (const [path, text] of Object.entries(item.files)) {
      if (!/^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.[a-z0-9]+$/.test(path)) throw new Error('Invalid project path.');
      const target = resolve(cwd, path);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, text, { flag: 'wx' });
    }
    // Start with the same synthetic files and a clean tree in both arms. In
    // particular, Git status must not give one client a free file listing.
    execFileSync('git', ['add', '--', '.'], options);
    execFileSync('git', ['-c', 'user.name=Example', '-c', 'user.email=sample@example.invalid',
      'commit', '--quiet', '-m', 'Initial project'], { ...options, env: { ...env,
        GIT_AUTHOR_DATE: '2026-01-01T00:00:00Z', GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z' } });
    const instructions = await readFile(guide, 'utf8');
    if (instructions !== projectRules) throw new Error('Unexpected project instructions.');
    await writeFile(config, JSON.stringify({ files: Object.keys(item.files), file: item.file,
      publicTests: item.publicTests, arm: 'baseline', report: item.report ?? 'focus', log }), { flag: 'wx', mode: 0o600 });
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
    const markTurn = turn => appendFileSync(log, JSON.stringify({ turn }) + '\n');
    const host = [];
    let position, proof = null, verified, broken = false;
    const current = () => readFile(resolve(cwd, item.file), 'utf8');
    const enabled = arm === 'optimized' && !!item.file && item.countsOnly === true;
    const finish = finishOnSave({
      approved: enabled, countsOnly: item.countsOnly, language: item.language,
      original: item.file && sha256(item.files[item.file]),
      revision: async () => sha256(await current()),
      async check() {
        broken = true;
        const { counts } = fromSuite(await render(item.report, await current(), item.publicTests));
        host.push({ stage: 'suite', position, counts });
        broken = false;
        return counts;
      },
      async regression() {
        broken = true;
        const contents = await current();
        const total = item.regressions.length;
        let passed = 0;
        for (const test of item.regressions) if (await gradeCode(contents, [test])) passed++;
        const counts = { total, passed, failed: total - passed, cancelled: 0, skipped: 0, todo: 0 };
        host.push({ stage: 'regression', position, counts });
        broken = false;
        return counts;
      },
    });
    async function ready(body, at) {
      if (!enabled || at < 1 || !matchingSave(agent, body, item.file)) return null;
      const ledger = (await readFile(log, 'utf8')).trimEnd().split('\n').map(line => JSON.parse(line));
      const entry = ledger.at(-1);
      if (ledger.at(-2)?.turn !== at || entry.tool !== 'write_file' || entry.ok !== true ||
          entry.state?.last !== null || entry.state.automatic !== false) return null;
      position = ledger.filter(e => e.tool).length - 1;
      const revision = entry.state.revision;
      const receipt = await finish({ drained: true, singleSave: true, confirmed: true, revision });
      if (broken) throw Error('Host verification failed.');
      if (!receipt) return null;
      verified = revision;
      proof = receipt;
      return receipt.text;
    }
    const result = await work(run, markTurn, ready);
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
        if (entry.before) throw Error('Unexpected automatic test.');
        delete entry.state;
        tools.push({ ...entry, at });
      }
    }
    if (tools.some(t => t.broken)) throw new Error('The test environment failed.');
    if (proof && (sha256(final) !== verified || position !== tools.length - 1)) {
      throw Error('File or ledger changed after verification.');
    }
    return { result, tools, final, host, proof };
  });
}
