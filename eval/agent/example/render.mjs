import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gradeCode } from '../code-grade.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const focus = ['test/save-check.test.mjs'];
const broad = [...focus, ...['agent-score', 'accept-engine', 'json-object', 'snippet',
  'rejection', 'precheck-hook', 'native-task-hook'].map(s => 'test/' + s + '.test.mjs')];

// This host uses the two existing suites from eval/reporter/measure.mjs.
// Both renderings come from the same run. Do not send local paths or
// nondeterministic timings to the model. Keep the entire failure report.
function stable(text) {
  return text.replaceAll('\r\n', '\n').replaceAll(pathToFileURL(root).href, './')
    .replaceAll(root, './').replaceAll(root.replaceAll('\\', '/'), './')
    .replace(/\(\d+(?:\.\d+)?ms\)$/gm, '(time)')
    .replace(/^(ℹ duration_ms) \d+(?:\.\d+)?$/gm, '$1 [elapsed]');
}

export async function render(kind, source, tests) {
  if (!['green', 'focus', 'mixed'].includes(kind) || (!!tests !== (typeof source === 'string')) ||
      tests && (tests.length !== 2 || kind === 'mixed')) throw new Error('Invalid suite.');
  const files = [...(kind === 'focus' ? focus : broad)];
  const env = { ...process.env, NO_COLOR: '1' };
  for (const key of ['NODE_TEST_CONTEXT', 'FORCE_COLOR', 'NODE_OPTIONS', 'APE_WORKSPACE_CONFIG']) delete env[key];
  // Track the first failed public test in this exact run. The study host
  // receives an ordinal only. No second execution or parsing of stderr.
  let failures = 0, failedCase = null;
  if (tests) {
    const cases = [];
    for (const example of tests) {
      const pass = await gradeCode(source, [example]);
      cases.push({ pass, example });
      if (!pass) {
        failures++;
        failedCase ??= cases.length;
      }
    }
    env.APE_SUITE_PUBLIC = JSON.stringify(cases);
    files.push('eval/agent/suite/public.mjs');
  }
  if (kind === 'mixed') {
    files.push('eval/reporter/declined.mjs');
    failures++;
  }
  const result = spawnSync(process.execPath, ['--test', '--test-concurrency=1',
    '--test-reporter=spec', '--test-reporter-destination=stdout',
    '--test-reporter=./reporter.mjs', '--test-reporter-destination=stderr', ...files],
  { cwd: root, encoding: 'utf8', windowsHide: true, env, timeout: 45000 });
  const total = (kind === 'focus' ? 6 : 55) + (tests?.length ?? 0) + Number(kind === 'mixed');
  if (result.error || result.status !== Number(!!failures)) throw new Error('Unexpected test exit.');
  const { stdout, stderr } = result;
  const lines = stdout.split('\n');
  const kept = lines.filter(line => !line.startsWith('✔ '));
  if (lines.length - kept.length !== total - failures || kept.join('\n') !== stderr ||
      !stderr.includes('ℹ pass ' + (total - failures) + '\n') || !stderr.includes('ℹ fail ' + failures + '\n') ||
      !stderr.includes('ℹ tests ' + total + '\n') || kind === 'mixed' && !stderr.includes('Save should be enabled again')) {
    throw new Error('Test counts or report contents changed.');
  }
  const baseline = stable(stdout), optimized = stable(stderr);
  if (/[A-Za-z]:[\\/]|file:\/\/\/|\/(?:home|Users)\//.test(baseline)) throw new Error('Unexpected absolute path.');
  return { failedCase, baseline, optimized, ok: !failures, removed: total - failures };
}
