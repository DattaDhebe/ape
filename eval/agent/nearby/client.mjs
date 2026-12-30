import assert from 'node:assert/strict';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { hookCommand } from '../../../on-demand-setup.mjs';
import { readText, sha256 } from '../../run.mjs';
import { listHooks } from '../cue/list.mjs';
import { withFixture } from '../native/fixture.mjs';
import { executable } from '../runtime.mjs';

export const guidance = 'Keep the exported solve function compatible. Do not change tests. Use the project check tool for verification.';
const cli = fileURLToPath(new URL('../../../ape-start.mjs', import.meta.url));
const tools = fileURLToPath(new URL('./tools.mjs', import.meta.url));
const pinned = 'e1d64d47112ee46aa4d59b22e0278e1b9a79056b533e129ab9728baf85ab69cb';
const create = { flag: 'wx', mode: 0o600 };
const timeout = 5100000;

// Reachable only for a newly created disposable project and home. Check the
// exact installed script and both client definitions before any hook review.
async function install({ home, cwd, env }, agent) {
  const setup = flag => execFileSync(process.execPath, [cli, 'setup', '--on-demand', '--agent', 'both', flag],
    { cwd, env, windowsHide: true, stdio: 'pipe' });
  setup('--yes');
  setup('--check');
  const command = hookCommand(cwd);
  const codexFile = join(cwd, '.codex', 'hooks.json');
  assert.equal(sha256(await readText(join(cwd, '.ape-sibling.mjs'))), pinned);
  for (const file of [codexFile, join(cwd, '.claude', 'settings.json')]) {
    assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), { hooks: { PostToolUse: [{
      matcher: '^(apply_patch|Edit|Write)$', hooks: [{ type: 'command', command, timeout: 5 }],
    }] } });
  }
  if (agent === 'codex') {
    assert.equal(env.CODEX_HOME, home);
    const cfg = join(home, 'config.toml');
    const project = '[projects.' + JSON.stringify(cwd) + ']\ntrust_level = "trusted"\n';
    const inspect = async status => {
      const hooks = await listHooks(cwd, env);
      const [h] = hooks;
      assert.ok(hooks.length === 1 && h.enabled && !h.isManaged && h.source === 'project' &&
        h.eventName === 'postToolUse' && h.trustStatus === status && h.command === command &&
        h.handlerType === 'command' && h.timeoutSec === 5 && !h.async && h.key && h.currentHash &&
        relative(codexFile, h.sourcePath) === '', 'Unexpected project hook.');
      return h;
    };
    const before = await inspect('untrusted');
    assert.equal(await readFile(cfg, 'utf8'), project);
    const state = '[hooks.state.' + JSON.stringify(before.key) + ']\ntrusted_hash = ' +
      JSON.stringify(before.currentHash) + '\n';
    await writeFile(cfg, state, { flag: 'a' });
    const after = await inspect('trusted');
    assert.ok(before.key === after.key && before.currentHash === after.currentHash);
  }
  return () => setup('--check');
}

const lines = text => text.replaceAll('\r\n', '\n').replace(/\n$/, '').split('\n');

// The bridge validates the model's call before forwarding it. Independently
// bind one whole-file replacement to that call ID and the current revision.
function edits(cwd, file) {
  const target = join(cwd, file);
  const issued = new Set();
  let expected;
  function authorize(id, patch) {
    assert.ok(!expected && typeof id === 'string' && id.trim() && !issued.has(id));
    assert.ok(typeof patch === 'string' && patch.length <= 131072 && !patch.includes('\0'));
    const before = lines(readFileSync(target, 'utf8'));
    const parts = lines(patch);
    const header = ['*** Begin Patch', '*** Update File: ' + file, '@@', ...before.map(s => '-' + s)];
    assert.ok(parts.pop() === '*** End Patch' && header.every((s, i) => s === parts[i]));
    const added = parts.slice(header.length);
    assert.ok(added.length && added.every(s => s.startsWith('+')));
    issued.add(id);
    expected = { id, before, after: added.map(s => s.slice(1)) };
  }
  function check(item) {
    assert.ok(expected && expected.id === item.id && item.changes.length === 1);
    const [change] = item.changes;
    assert.equal(change.path, target);
    assert.deepEqual(change.kind, { type: 'update', move_path: null });
    // Check the actual proposed diff, including unchanged context and
    // separated hunks. Never accept a different edit for a known call ID.
    let cursor = 0;
    const result = [];
    for (const line of lines(change.diff)) {
      const hunk = /^@@ -(\d+)(?:,(\d+))? \+\d+(?:,\d+)? @@/.exec(line);
      if (hunk) {
        const start = Number(hunk[1]) - Number(hunk[2] !== '0');
        assert.ok(start >= cursor && start <= expected.before.length);
        result.push(...expected.before.slice(cursor, start));
        cursor = start;
      } else if (line !== '\\ No newline at end of file') {
        assert.ok(/^[ +-]/.test(line));
        if (line[0] !== '+') assert.ok(expected.before[cursor++] === line.slice(1));
        if (line[0] !== '-') result.push(line.slice(1));
      }
    }
    result.push(...expected.before.slice(cursor));
    assert.ok(result.length === expected.after.length && result.every((s, i) => s === expected.after[i]),
      'Unexpected proposed file contents.');
    expected = null;
  }
  return { authorize, check };
}

async function codex(url, { cwd, env, home, root }, repo, prompt, edit, model) {
  // The stock local profile lacks a native patch tool. Reuse the bundled
  // patch schema and instructions under the real local model name, with
  // deferred search disabled so all project tools are visible on turn one.
  const catalog = JSON.parse(execFileSync(executable('codex'), ['debug', 'models', '--bundled'],
    { cwd, env, windowsHide: true, stdio: 'pipe', maxBuffer: 12 * 1024 * 1024 }));
  const template = catalog.models.find(m => m.slug === 'gpt-5.5');
  assert.equal(template.apply_patch_tool_type, 'freeform');
  const path = join(root, 'catalog.json');
  const entry = { ...template, slug: model, display_name: model, supports_search_tool: false };
  await writeFile(path, JSON.stringify({ models: [entry] }), create);
  const allowed = ['list_files', 'read_file', 'check'];
  const settings = [
    'model_catalog_json=' + JSON.stringify(path),
    'model_provider="ollama"', 'analytics.enabled=false', 'features.shell_tool=false',
    'features.multi_agent=false', 'features.goals=false', 'web_search="disabled"', 'features.apps=false',
    'mcp_servers.repo.command=' + JSON.stringify(repo.command),
    'mcp_servers.repo.args=' + JSON.stringify(repo.args),
    'mcp_servers.repo.cwd=' + JSON.stringify(cwd),
    'mcp_servers.repo.env.APE_WORKSPACE_CONFIG=' + JSON.stringify(repo.env.APE_WORKSPACE_CONFIG),
    'mcp_servers.repo.required=true', 'mcp_servers.repo.enabled_tools=' + JSON.stringify(allowed),
    ...allowed.map(name => 'mcp_servers.repo.tools.' + name + '.approval_mode="approve"'),
  ];
  const child = spawn(executable('codex'), ['app-server', '--stdio', ...settings.flatMap(s => ['-c', s])], {
    cwd, env: { ...env, CODEX_OSS_BASE_URL: url + '/v1' }, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'],
  });
  const closed = once(child, 'close');
  const timer = setTimeout(() => child.kill('SIGKILL'), timeout);
  const send = msg => child.stdin.write(JSON.stringify(msg) + '\n');
  let threadId, pending, finished = false, stdout = '';
  try {
    child.stdin.on('error', () => {});
    send({ method: 'initialize', id: 1, params: { clientInfo: { name: 'ape_nearby', version: '1' } } });
    for await (const line of createInterface({ input: child.stdout })) {
      const { id, method, params, result, error } = JSON.parse(line);
      if (error) throw Error('Codex app server failed.');
      if (!method && id === 1) {
        assert.equal(relative(home, result.codexHome), '');
        send({ method: 'initialized' });
        send({ method: 'thread/start', id: 2, params: { cwd, model, modelProvider: 'ollama',
          sandbox: 'workspace-write', approvalPolicy: 'on-request', ephemeral: true } });
      } else if (!method && id === 2) {
        threadId = result.thread.id;
        send({ method: 'turn/start', id: 3, params: { threadId, input: [{ type: 'text', text: prompt, text_elements: [] }] } });
      } else if (method === 'item/started' && params.item.type === 'fileChange') {
        assert.ok(threadId && params.threadId === threadId && params.turnId && !pending);
        edit.check(params.item);
        pending = { turn: params.turnId, id: params.item.id, approved: false };
      } else if (method && id != null) {
        assert.equal(method, 'item/fileChange/requestApproval');
        assert.ok(pending && !pending.approved && !params.grantRoot && params.threadId === threadId &&
          pending.turn === params.turnId && pending.id === params.itemId);
        pending.approved = true;
        send({ id, result: { decision: 'accept' } });
      } else if (method === 'item/completed' && params.item.type === 'fileChange') {
        assert.ok(pending && params.threadId === threadId && pending.turn === params.turnId &&
          pending.id === params.item.id);
        pending = null;
      } else if (method === 'item/completed' && params.item.type === 'agentMessage') {
        assert.equal(params.threadId, threadId);
        stdout = params.item.text;
      } else if (method === 'turn/completed') {
        finished = !pending && params.threadId === threadId && params.turn.status === 'completed';
        child.stdin.end();
      }
    }
    const [code] = await closed;
    return { ok: finished && code === 0, stdout, finished, code };
  } finally {
    clearTimeout(timer);
    if (child.exitCode === null && !child.signalCode) child.kill('SIGKILL');
  }
}

function claude(url, model, limit, { cwd, env }, repo, item) {
  const args = ['-p', '--model', model, '--output-format', 'json', '--no-session-persistence',
    '--tools', 'Read', 'Edit', 'Write', '--strict-mcp-config', '--mcp-config', JSON.stringify({ mcpServers: { repo } }),
    '--allowedTools', ...Object.keys(item.files).map(name => 'Read(./' + name + ')'),
    'Edit(./' + item.file + ')', 'Write(./' + item.file + ')', 'mcp__repo__list_files', 'mcp__repo__check',
    '--setting-sources', 'project', '--permission-mode', 'dontAsk', '--disable-slash-commands', '--max-turns', String(limit)];
  return new Promise(resolve => {
    const child = execFile(executable('claude'), args, { cwd, windowsHide: true, timeout, maxBuffer: 4 * 1024 * 1024,
      env: { ...env, ANTHROPIC_BASE_URL: url, ANTHROPIC_MODEL: model,
        ANTHROPIC_DEFAULT_HAIKU_MODEL: model, CLAUDE_CODE_SUBAGENT_MODEL: model },
    }, (error, stdout) => resolve({ ok: !error, stdout }));
    child.stdin.on('error', () => {});
    child.stdin.end(item.request);
  });
}

export function withProjects(work) {
  return withFixture(open => work(({ agent, arm, item }, visit) => open(agent, 'baseline', async fixture => {
    assert.ok(arm === 'baseline' || arm === 'nearby');
    const { root, cwd, env } = fixture;
    const { file, files, publicTests, request } = item;
    assert.ok(typeof file === 'string' && /^[a-z][a-z0-9_-]*\.js$/.test(file) &&
      !/^(?:con|prn|aux|nul|com\d|lpt\d)\./.test(file) && typeof request === 'string' && request.trim());
    const test = file.slice(0, -3) + '.test.js';
    assert.deepEqual(Object.keys(files).sort(), [file, test].sort());
    assert.ok(Array.isArray(publicTests) && publicTests.length === 3);
    const project = { ...files, 'AGENTS.md': guidance + '\n', 'CLAUDE.md': guidance + '\n' };
    for (const [name, text] of Object.entries(project)) {
      assert.ok(typeof text === 'string' && text.trim());
      await writeFile(join(cwd, name), text, create);
    }
    const info = join(cwd, '.git', 'info');
    await mkdir(info, { recursive: true });
    await writeFile(join(info, 'exclude'),
      '/.codex/hooks.json\n/.claude/settings.json\n/.ape-sibling.mjs\n/.ape-on-demand.json\n', create);
    const verify = arm === 'nearby' ? await install(fixture, agent) : () => {};
    const git = (...args) => execFileSync('git', args, { cwd, env: { ...env,
      GIT_AUTHOR_DATE: '2026-01-01T00:00:00Z', GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z' },
      windowsHide: true, encoding: 'utf8', stdio: 'pipe' });
    git('add', '--', ...Object.keys(project));
    git('-c', 'user.name=Example', '-c', 'user.email=sample@example.invalid', 'commit', '--quiet', '-m', 'Initial project');
    assert.equal(git('status', '--porcelain'), '');
    const config = join(root, 'config.json');
    await writeFile(config, JSON.stringify({ file, publicTests, agent }), create);
    const repo = { command: process.execPath, args: [tools], env: { APE_WORKSPACE_CONFIG: config } };
    const edit = edits(cwd, file);
    let started = false;
    function run(url, model, limit) {
      assert.ok(!started && /^http:\/\/127\.0\.0\.1:\d{1,5}\/[A-Za-z0-9_-]+$/.test(url) &&
        typeof model === 'string' && model.trim() && Number.isSafeInteger(limit) && limit > 0);
      started = true;
      return agent === 'codex' ? codex(url, fixture, repo, request, edit, model) : claude(url, model, limit, fixture, repo, item);
    }
    const result = await visit({ run, cwd, authorize: edit.authorize });
    verify();
    assert.equal(git('status', '--porcelain', '--', '.', ':!' + file), '');
    for (const [name, text] of Object.entries(project)) {
      if (name !== file) assert.ok(await readFile(join(cwd, name), 'utf8') === text, 'Unexpected fixture edit.');
    }
    return { result, final: await readFile(join(cwd, file), 'utf8') };
  })));
}
