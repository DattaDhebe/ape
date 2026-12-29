import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { readText, sha256 } from '../../run.mjs';
import { listHooks } from '../cue/list.mjs';
import { withFixture } from '../native/fixture.mjs';
import { project } from '../native/client.mjs';

const scriptDigest = 'c85c5fcccf68fb7132e4fab35219083a150a7017c79b65b41cd2a22f520ad5dd';
const create = { flag: 'wx', mode: 0o600 };

async function install({ cwd, root, home, env }, agent) {
  const codex = agent === 'codex';
  const config = join(home, 'config.toml');
  const project = '[projects.' + JSON.stringify(cwd) + ']\ntrust_level = "trusted"\n';
  const source = Buffer.from(await readText(new URL('../../../profiles/label-hook.mjs', import.meta.url)));
  if (sha256(source.toString()) !== scriptDigest) throw new Error('Unexpected hook source.');
  const script = join(root, 'label-hook.mjs').replaceAll('\\', '/');
  if (!/^(?:[a-z]:)?\/[a-z0-9_./ -]+$/i.test(script)) throw new Error('Unsupported test path.');
  await writeFile(script, source, create);
  const command = 'node --permission --allow-fs-read="' + script + '" "' + script + '"';
  const settings = JSON.stringify({ hooks: { UserPromptSubmit: [{ hooks: [{ type: 'command', command, timeout: 5 }] }] } });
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
        h.eventName !== 'userPromptSubmit' || h.trustStatus !== status || !h.key || !h.currentHash ||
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

// A fresh synthetic checkout and reviewed home per attempt. Exclude the
// hook definition from both starting commits so the native Git reminder
// remains identical. The baseline never installs or executes the hook.
export function withProjects(work) {
  return withFixture(open => work(({ agent, arm, request }, run) => {
    if (!['baseline', 'optimized'].includes(arm)) throw Error('Unknown setup.');
    const wrap = (name, mode, start) => open(name, 'baseline', async fixture => {
      if (name !== agent || mode !== arm) throw Error('Unexpected client.');
      const info = join(fixture.cwd, '.git', 'info');
      await mkdir(info, { recursive: true });
      await writeFile(join(info, 'exclude'), '/.codex/\n/.claude/\n', create);
      if (arm === 'optimized') await install(fixture, agent);
      return start(fixture);
    });
    const item = { request, files: { 'README.md': 'Use the supplied facts for each task.\n' } };
    return project(wrap, { agent, arm, item }, run);
  }));
}
