// Standalone OpenCode uses an explicit title in both setups to avoid a
// second, unrelated provider request for a session title.
import { execFile } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';

const launch = promisify(execFile);
export async function opencode({ cwd, home, env, baseURL, model, request }) {
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}\/[\w-]+\/v1$/.test(baseURL)) throw Error('Local provider required.');
  const binary = process.env.APE_OPENCODE_BIN || 'opencode';
  const options = { cwd, windowsHide: true, timeout: 300_000,
    env: { ...env, APE_FIXTURE_KEY: 'mock-only', XDG_CONFIG_HOME: join(home, 'config'),
      XDG_CACHE_HOME: join(home, 'cache'), XDG_DATA_HOME: join(home, 'data'), XDG_STATE_HOME: join(home, 'state'),
      OPENCODE_DISABLE_AUTOUPDATE: '1', OPENCODE_DISABLE_MODELS_FETCH: '1',
      OPENCODE_DISABLE_TELEMETRY: '1', OPENCODE_DISABLE_DEFAULT_PLUGINS: '1' } };
  if ((await launch(binary, ['--version'], options)).stdout.trim() !== 'opencode v2.6.7') {
    throw Error('Expected OpenCode 2.6.7.');
  }
  const config = { providers: { fixture: { name: 'Local only', env: ['APE_FIXTURE_KEY'],
    package: '@opencode/ai/providers/openai-compatible', settings: { baseURL },
    models: { [model]: { name: 'Local study' } } } } };
  await writeFile(join(cwd, 'opencode.jsonc'), JSON.stringify(config), { flag: 'wx' });
  const task = launch(binary, ['run', '--standalone', '--model', 'fixture/' + model,
    '--format', 'json', '--title', 'Short task', request], options);
  task.child.stdin.end();
  const result = await task.catch(() => null);
  const events = result?.stdout.trim().split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line)) ?? [];
  const text = events.filter(e => e.type === 'text').map(e => e.part.text).join('').trim();
  return { text, ok: !!text && !events.some(e => e.type === 'error') };
}
