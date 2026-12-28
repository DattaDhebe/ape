import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Headless Qwen Code in a disposable benchmark project and client home.
export async function qwen({ cwd, home, env, baseURL, model, request }) {
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}\/[\w-]+\/v1$/.test(baseURL)) throw Error('Local provider required.');
  const root = new URL('../../../.agent-local/qwen-study/node_modules/@qwen-code/qwen-code/', import.meta.url);
  const pkg = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
  if (pkg.name !== '@qwen-code/qwen-code' || pkg.version !== '0.33.1') throw Error('Expected Qwen Code 0.33.1.');
  const config = join(home, '.qwen');
  await mkdir(config);
  await writeFile(join(config, 'settings.json'), JSON.stringify({
    general: { enableAutoUpdate: false }, context: { fileName: 'AGENTS.md' },
    memory: { enableManagedAutoMemory: false }, permissions: { deny: ['*'] },
    modelProviders: { openai: [{ id: model, baseUrl: baseURL, envKey: 'OPENAI_API_KEY',
      generationConfig: { contextWindowSize: 24576, temperature: 0 } }] },
    tools: { eager: [] }, telemetry: { enabled: false }, privacy: { usageStatisticsEnabled: false },
  }), { flag: 'wx' });
  const child = spawn(process.execPath, [fileURLToPath(new URL('cli-entry.js', root)),
    '--auth-type', 'openai', '--model', model, '--openai-base-url', baseURL,
    '--max-tool-calls', '0', '--exclude-tools', 'tool_call,tool_search,task_stop', '--output-format', 'json', '-p', request], {
    cwd, windowsHide: true, timeout: 660000, stdio: ['ignore', 'pipe', 'ignore'],
    env: { ...env, HOME: home, USERPROFILE: home, APPDATA: home, LOCALAPPDATA: home,
      OPENAI_API_KEY: 'mock-only', QWEN_CODE_SKIP_UPDATE_CHECK_ONCE: '1', QWEN_DISABLE_AUTO_TITLE: '1',
      QWEN_CODE_DISABLE_PRECONNECT: '1', QWEN_CODE_DISABLE_LSP: '1',
      QWEN_USAGE_STATISTICS_ENABLED: 'false', QWEN_TELEMETRY_ENABLED: 'false' },
  });
  let output = '';
  child.stdout.setEncoding('utf8').on('data', s => { output += s; });
  const [code] = await once(child, 'close');
  const failed = { text: '', ok: false };
  if (code !== 0) return failed;
  let result;
  try { result = JSON.parse(output).at(-1); } catch { return failed; }
  if (result?.type !== 'result' || result.subtype !== 'success' || result.is_error !== false ||
      typeof result.result !== 'string') return failed;
  return { text: result.result, ok: true };
}
