import { execFile } from 'node:child_process';
import { appendFile, mkdir, writeFile, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import { executable } from '../runtime.mjs';
import { listHooks } from '../cue/list.mjs';
import { readText } from '../../run.mjs';

// This test observer runs only in a fresh synthetic project. No hook is
// installed by APE setup. Only the isolated ledger receives draft text.
function observe(fs, log, active, select, feedback) {
  const e = JSON.parse(fs.readFileSync(0, 'utf8'));
  const key = [e.session_id, e.turn_id ?? e.prompt_id];
  if (!key.every(k => typeof k === 'string' && k.length)) throw Error('Missing identifiers.');
  const record = obj => fs.appendFileSync(log, JSON.stringify({ key, ...obj }) + '\n', { mode: 0o600 });
  let response = {};
  if (e.hook_event_name === 'UserPromptSubmit' && !fs.existsSync(log)) {
    record({ range: active ? select(e.prompt) : null });
  } else if (e.hook_event_name === 'Stop') {
    const history = fs.readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse);
    if (JSON.stringify(history[0].key) !== JSON.stringify(key) ||
        history.length > 2 || e.stop_hook_active !== (history.length === 2)) throw Error('Invalid stop.');
    const answer = e.last_assistant_message ?? '';
    if (history.length === 1) response = feedback(history[0].range, answer) ?? {};
    record({ answer, retry: response.decision === 'block' });
  } else throw Error('Unexpected event.');
  console.log(JSON.stringify(response));
}

export async function policy() {
  const source = name => readText(new URL('../../../profiles/' + name + '.mjs', import.meta.url));
  return [(await source('word-range')).split('// Opt-in')[0],
    (await source('word-budget')).replace("import { correction } from './word-range.mjs';", '')]
    .join('\n').replaceAll('export function ', 'function ');
}

async function prepare({ cwd, env, home, root }, codex, active) {
  const script = join(root, 'check.mjs').replaceAll('\\', '/');
  const log = join(root, 'trace.jsonl').replaceAll('\\', '/');
  if (!/^(?:[a-z]:)?\/[a-z0-9_./ -]+$/i.test(script)) throw Error('Unsupported path.');
  const src = "import * as fs from 'node:fs';\n" + await policy() + '\n(' + observe.toString() +
    ')(fs,' + JSON.stringify(log) + ',' + active + ',selectRange,correction);\n';
  const create = { flag: 'wx', mode: 0o600 };
  await writeFile(script, src, create);
  const command = 'node --permission --allow-fs-read="' + script + '" --allow-fs-read="' + log +
    '" --allow-fs-write="' + log + '" "' + script + '"';
  const hooks = [{ hooks: [{ type: 'command', command, timeout: 5 }] }];
  const dir = join(cwd, codex ? '.codex' : '.claude');
  await mkdir(dir);
  const file = join(dir, codex ? 'hooks.json' : 'settings.json');
  const settings = JSON.stringify({ hooks: { Stop: hooks, UserPromptSubmit: hooks } });
  await writeFile(file, settings, create);
  if (!codex) return log;
  async function inspect(trust) {
    const found = await listHooks(cwd, env);
    if (!same(found.map(h => h.eventName).sort(), ['stop', 'userPromptSubmit']) ||
        !found.every(h => h.enabled && h.command === command && !h.isManaged && h.source === 'project' &&
          h.trustStatus === trust && h.key && h.currentHash && !h.async && h.timeoutSec === 5 &&
          h.handlerType === 'command' && !relative(file, h.sourcePath)) ||
        await readFile(file, 'utf8') !== settings || await readFile(script, 'utf8') !== src) throw Error('Unexpected hook.');
    return found.map(h => JSON.stringify(h.key) + ']\ntrusted_hash = ' + JSON.stringify(h.currentHash) + '\n').sort();
  }
  const original = await inspect('untrusted');
  for (const state of original) await appendFile(join(home, 'config.toml'), '[hooks.state.' + state);
  if (!same(original, await inspect('trusted'))) throw Error('Hook changed.');
  return log;
}

export async function launch({ open, agent, arm, item }, work) {
  return open(agent, 'baseline', async fixture => {
    const { cwd, env } = fixture;
    const codex = agent === 'codex';
    const log = await prepare(fixture, codex, arm === 'optimized');
    const result = await work((url, model, limit) => new Promise(resolve => {
      const args = codex ? ['exec', '--oss', '--local-provider', 'ollama', '--model', model,
        '--ephemeral', '--sandbox', 'read-only', '--json', '-c', 'analytics.enabled=false',
        '-c', 'web_search="disabled"', '-c', 'features.shell_tool=false', '-c', 'features.multi_agent=false',
        '-c', 'features.goals=false', '-c', 'features.apps=false', '-'] :
        ['-p', '--model', model, '--output-format', 'json', '--no-session-persistence', '--tools', '',
          '--strict-mcp-config', '--setting-sources', 'project', '--permission-mode', 'dontAsk',
          '--disable-slash-commands', '--max-turns', String(limit)];
      const scoped = { ...env, CODEX_OSS_BASE_URL: url + '/v1', ANTHROPIC_BASE_URL: url,
        ANTHROPIC_MODEL: model, ANTHROPIC_DEFAULT_HAIKU_MODEL: model, CLAUDE_CODE_SUBAGENT_MODEL: model };
      const child = execFile(executable(agent), args, { cwd, env: scoped, windowsHide: true, timeout: 1250000 },
        (err, stdout) => resolve({ ok: !err, stdout }));
      child.stdin.on('error', () => {});
      child.stdin.end(item.request);
    }));
    const [submit, ...stops] = (await readFile(log, 'utf8')).trimEnd().split('\n').map(JSON.parse);
    return { result, submit, stops };
  });
}
