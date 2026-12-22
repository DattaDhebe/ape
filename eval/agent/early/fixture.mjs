import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { listHooks } from '../cue/list.mjs';
import { sha256 } from '../../run.mjs';
import { render } from '../suite/render.mjs';
import { requestedTests } from '../../../profiles/test-request.mjs';

const create = { flag: 'wx', mode: 0o600 };

export function parseReport(pair) {
  const fields = ['tests', 'pass', 'fail', 'skipped', 'cancelled', 'todo'].map(key => {
    const matches = [...pair.optimized.matchAll(new RegExp('^ℹ ' + key + ' (\\d+)$', 'gm'))];
    if (matches.length !== 1) throw new Error('Invalid test totals.');
    return Number(matches[0][1]);
  });
  const [total, passed, failed, skipped, cancelled, todo] = fields;
  if (pair.ok !== !(failed || cancelled) || passed !== pair.removed) throw new Error('Test outcome mismatch.');
  return { total, passed, failed, skipped, cancelled, todo };
}

// Only the fixed test suite of the isolated fixture is approved. Files
// have already been written, and no client can edit until this returns.
export async function prepare({ cwd, root, env, home }, agent, arm, item) {
  const codex = agent === 'codex';
  const config = join(home, 'config.toml');
  const project = '[projects.' + JSON.stringify(cwd) + ']\ntrust_level = "trusted"\n';
  let counts, attempted = false;
  const proof = await requestedTests(item.request, {
    approved: arm === 'optimized',
    async check() {
      attempted = true;
      const actual = item.file ? await readFile(join(cwd, item.file), 'utf8') : undefined;
      if (actual !== item.files[item.file]) throw new Error('Changed fixture.');
      counts = parseReport(await render(item.report ?? 'focus', actual, item.publicTests));
      return counts;
    },
  });
  if (attempted && !proof) throw new Error('Unable to verify the approved run.');
  const receipt = join(root, 'receipt.json').replaceAll('\\', '/');
  const data = proof ? { text: proof.text, request: sha256(item.request) } : null;
  await writeFile(receipt, JSON.stringify(data), create);
  await install({ cwd, root, env, home, receipt, codex, config, project });
  return proof ? { ...proof, counts } : null;
}

async function install({ cwd, root, env, receipt, codex, config, project }) {
  const source = await readFile(new URL('./submit.mjs', import.meta.url));
  const script = join(root, 'submit.mjs').replaceAll('\\', '/');
  if (!/^(?:[a-z]:)?\/[a-z0-9_./ -]+$/i.test(script)) throw new Error('Unsupported test path.');
  await writeFile(script, source, create);
  const command = 'node --permission --allow-fs-read="' + script + '" --allow-fs-read="' + receipt + '" "' + script + '"';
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
