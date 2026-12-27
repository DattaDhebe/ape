// Same fixture, native settings and scoped tool server as ../boundary/client.mjs.
// The local adapter can inspect the host's actual last tool receipt before
// forwarding a continuation. Nothing here reads reference or grading cases.
import { finishRepair } from '../../../profiles/finish-repair.mjs';
import { matchingCheck } from './delivery.mjs';
import { execFile, execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256 } from '../../run.mjs';
import { fromSuite } from '../changes/cases.mjs';
import { render } from '../suite/render.mjs';
import { repairProof } from '../../../profiles/repair-proof.mjs';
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

function project(open, { item, arm, agent, completed }, work) {
  // The frozen fixture creates an empty project and client home. Its baseline
  // path installs no hook, including in the three arms tested here.
  return open(agent, 'baseline', async ({ root, cwd, env }) => {
    const config = join(root, 'config.json');
    const log = join(root, 'tools.jsonl');
    const options = { cwd, env, windowsHide: true, stdio: 'ignore' };
    const guide = join(cwd, agent === 'codex' ? 'AGENTS.md' : 'CLAUDE.md');
    if (!['baseline', 'receipts', 'optimized'].includes(arm)) throw new Error('Unknown setup.');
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
      publicTests: item.publicTests, arm: arm === 'baseline' ? 'baseline' : 'optimized', report: item.report ?? 'focus', log }), { flag: 'wx', mode: 0o600 });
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
    async function ready(body, at) {
      if (arm !== 'optimized' || !item.file || item.countsOnly !== true || at < 2) return null;
      // Tool ledger and the freshly adapted client message must agree.
      const ledger = (await readFile(log, 'utf8')).trimEnd().split('\n').map(line => JSON.parse(line));
      const check = ledger.at(-1);
      if (ledger.at(-2)?.turn !== at || check.tool !== 'check' || check.ok !== true ||
          !matchingCheck(agent, body, check.digest)) return null;
      const current = sha256(await readFile(resolve(cwd, item.file), 'utf8'));
      return finishRepair({ approved: true, countsOnly: item.countsOnly, drained: true, singleCheck: true,
        state: check.state, original: sha256(item.files[item.file]), current });
    }
    const result = await work(run, markTurn, ready);
    if (await readFile(guide, 'utf8') !== instructions) throw new Error('Project instructions changed.');
    for (const [path, text] of Object.entries(item.files)) {
      if (path !== item.file && await readFile(resolve(cwd, path), 'utf8') !== text) throw new Error('Unexpected file edit.');
    }
    const final = item.file ? await readFile(resolve(cwd, item.file), 'utf8') : null;
    const tools = [];
    let at = 0, state = null;
    const host = [];
    for (const line of (await readFile(log, 'utf8')).split('\n').filter(Boolean)) {
      const entry = JSON.parse(line);
      if (Object.hasOwn(entry, 'turn')) {
        if (entry.turn !== ++at) throw new Error('Turn sequence changed.');
      } else {
        if (!at) throw new Error('Tool ran before model call.');
        if (entry.before) {
          host.push({ stage: 'before', position: tools.length, counts: entry.before });
          continue;
        }
        if (item.file) {
          state = entry.state;
          delete entry.state;
        }
        tools.push({ ...entry, at });
      }
    }
    if (tools.some(t => t.broken)) throw new Error('The test environment failed.');
    let proof = null;
    if (item.file && completed(result)) {
      const current = () => readFile(resolve(cwd, item.file), 'utf8');
      const receipt = repairProof({
        approved: true, before: true, automatic: arm !== 'baseline', state,
        revision: async () => sha256(await current()),
        async check() {
          const { counts } = fromSuite(await render(item.report, await current(), item.publicTests));
          host.push({ stage: 'after', position: tools.length, counts });
          return counts;
        },
      });
      proof = await receipt.finish(true);
      if (await current() !== final) throw new Error('The submitted file changed during final verification.');
    }
    return { result, tools, final, host, proof };
  });
}
