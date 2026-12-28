// Offline integration test. The only hook, test request and scripted
// provider response are constants. Each client gets a fresh disposable home.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { listHooks } from '../eval/agent/cue/list.mjs';
import { localMessage } from '../eval/agent/finish/delivery.mjs';
import { withFixture } from '../eval/agent/native/fixture.mjs';
import { executable } from '../eval/agent/runtime.mjs';
import { bridge } from '../eval/agent/workspace/bridge.mjs';

const versions = { codex: 'codex-cli 0.177.4', claude: '2.1.351 (Claude Code)' };
const model = 'qwen3:4b-instruct';
const request = 'Return fruit as JSON from sample.json.';
const target = '{"fruit":"lemon"}';
const cases = {
  control: { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: target } },
  stop: { continue: false, stopReason: target },
  block: { decision: 'block', reason: target },
};
const create = { flag: 'wx', mode: 0o600 };

async function install(agent, variant, { cwd, root, home, env }) {
  const codex = agent === 'codex';
  const dir = join(cwd, codex ? '.codex' : '.claude');
  const file = join(dir, codex ? 'hooks.json' : 'settings.json');
  const script = join(root, 'submit.mjs').replaceAll('\\', '/');
  const seen = join(root, 'seen.txt').replaceAll('\\', '/');
  for (const path of [script, seen]) assert.match(path, /^(?:[a-z]:)?\/[a-z0-9_./ -]+$/i);
  const source = `import { writeFileSync } from 'node:fs';
let text = '';
for await (const chunk of process.stdin.setEncoding('utf8')) text += chunk;
const event = JSON.parse(text);
if (event.hook_event_name === 'UserPromptSubmit' && event.prompt === ${JSON.stringify(request)}) {
  writeFileSync(${JSON.stringify(seen)}, 'seen', { flag: 'wx' });
  console.log(${JSON.stringify(JSON.stringify(cases[variant]))});
}`;
  await writeFile(script, source, create);
  await mkdir(dir);
  await writeFile(join(cwd, 'sample.json'), target, create);
  const command = 'node --permission --allow-fs-read="' + script + '" --allow-fs-write="' + seen + '" "' + script + '"';
  const settings = JSON.stringify({ hooks: { UserPromptSubmit: [{ hooks: [{ type: 'command', command, timeout: 5 }] }] } });
  await writeFile(file, settings, create);
  if (!codex) return seen;

  // Check the complete synthetic definition before and after its approval.
  // Both the hook and the trust record disappear with this one fixture.
  async function inspect(status) {
    const hooks = await listHooks(cwd, env);
    const [hook] = hooks;
    assert.ok(hooks.length === 1 && hook.enabled && !hook.isManaged && hook.source === 'project' &&
      hook.eventName === 'userPromptSubmit' && hook.trustStatus === status && hook.key && hook.currentHash &&
      hook.handlerType === 'command' && hook.command === command && hook.timeoutSec === 5 && !hook.async &&
      relative(file, hook.sourcePath) === '' && await readFile(script, 'utf8') === source &&
      await readFile(file, 'utf8') === settings);
    return hook;
  }
  const config = join(home, 'config.toml');
  const project = '[projects.' + JSON.stringify(cwd) + ']\ntrust_level = "trusted"\n';
  const hook = await inspect('untrusted');
  assert.equal(await readFile(config, 'utf8'), project);
  const state = '[hooks.state.' + JSON.stringify(hook.key) + ']\ntrusted_hash = ' + JSON.stringify(hook.currentHash) + '\n';
  await writeFile(config, state, { flag: 'a' });
  const reviewed = await inspect('trusted');
  assert.ok(reviewed.key === hook.key && reviewed.currentHash === hook.currentHash);
  return seen;
}

function answer(agent, structured, stdout) {
  if (!structured) return stdout.trim();
  if (agent === 'claude') {
    const event = JSON.parse(stdout);
    assert.ok(event.type === 'result' && event.subtype === 'success' && event.is_error === false);
    assert.equal(typeof event.result, 'string');
    return event.result.trim();
  }
  const events = stdout.trim().split(/\r?\n/).map(line => JSON.parse(line));
  assert.equal(events.at(-1)?.type, 'turn.completed');
  const messages = events.filter(e => e.type === 'item.completed' && e.item?.type === 'agent_message');
  assert.ok(messages.length <= 1);
  return messages.length ? messages[0].item.text.trim() : '';
}

async function check(agent, variant, structured, fixture) {
  const { cwd, env } = fixture;
  const seen = await install(agent, variant, fixture);
  const args = agent === 'codex' ? [
    'exec', '--oss', '--local-provider', 'ollama', '--model', model, '--ephemeral', '--sandbox', 'read-only',
    ...(structured ? ['--json'] : []), ...['analytics.enabled=false', 'features.shell_tool=false',
      'features.multi_agent=false', 'features.goals=false', 'web_search="disabled"', 'features.apps=false']
      .flatMap(s => ['-c', s]), '-',
  ] : [
    '-p', '--model', model, '--output-format', structured ? 'json' : 'text', '--no-session-persistence',
    '--tools', '', '--strict-mcp-config', '--setting-sources', 'project', '--permission-mode', 'dontAsk',
    '--disable-slash-commands', '--max-turns', '1',
  ];
  let cli, calls = 0;
  const run = async url => {
    const options = {
      cwd, env: { ...env, CODEX_OSS_BASE_URL: url + '/v1', ANTHROPIC_BASE_URL: url,
        ANTHROPIC_MODEL: model, ANTHROPIC_DEFAULT_HAIKU_MODEL: model, CLAUDE_CODE_SUBAGENT_MODEL: model },
      windowsHide: true, timeout: 60000, maxBuffer: 1 << 22,
    };
    cli = await new Promise(resolve => {
      const child = execFile(executable(agent), args, options, (err, stdout) => resolve({ ok: !err, stdout }));
      child.stdin.on('error', () => {});
      child.stdin.end(request);
    });
    return cli;
  };
  const control = variant === 'control';
  const result = await bridge({ model, agent, limit: 1, run }, ({ packet, res }) => {
    calls++;
    const messages = JSON.stringify(agent === 'codex' ? packet.input : packet.messages);
    assert.ok(control && messages.includes(request) && messages.includes(JSON.stringify(target).slice(1, -1)));
    return localMessage(res, agent, target, model);
  }).catch(error => {
    // Zero messages is expected only if a stopping hook actually ran.
    if (control || calls || !cli?.ok || error.message !== agent + ' never reached the local provider.') throw error;
    return { count: 0, capped: false };
  });
  assert.equal(await readFile(seen, 'utf8'), 'seen');
  assert.ok(cli.ok && !result.capped && calls === result.count && calls === Number(control));
  const text = answer(agent, structured, cli.stdout);
  assert.equal(text === target, control);
  if (!control) {
    if (agent === 'codex') assert.equal(text, '');
    else assert.ok(text.includes(target) && /hook/i.test(text));
  }
}

let stage = 'fixture';
try {
  await withFixture(async open => {
    for (const [agent, expected] of Object.entries(versions)) {
      stage = agent + ' version';
      await open(agent, 'baseline', ({ cwd, env }) => {
        const version = execFileSync(executable(agent), ['--version'], { cwd, env, windowsHide: true,
          encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
        assert.equal(version.trim(), expected);
      });
      for (const structured of [true, false]) {
        for (const variant of structured ? ['control', 'stop', 'block'] : ['stop', 'block']) {
          stage = [agent, structured ? 'structured' : 'plain', variant].join(' ');
          await open(agent, 'baseline', fixture => check(agent, variant, structured, fixture));
        }
      }
      console.log(agent, '5 normal exits. Stop and block sent 0 requests and delivered 0/4 exact answers.' +
        ' Control sent 1 scripted request and delivered 1/1 exact answer.');
    }
  });
} catch {
  // Even an assertion failure must never dump client output or local paths.
  console.error('Submission check failed during ' + stage + '.');
  process.exitCode = 1;
}
