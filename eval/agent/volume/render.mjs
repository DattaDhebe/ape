import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gradeCode } from '../code-grade.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const focus = ['test/save-check.test.mjs'];
const broad = [...focus, ...[
  'agent-score', 'accept-engine', 'json-object', 'snippet', 'rejection',
  'precheck-hook', 'native-task-hook', 'agent-feedback', 'agent-learn', 'agent-loops',
  'agent-routing', 'brief', 'compare-math', 'decision', 'eval',
  'file-cue', 'project-turn', 'rows-codec', 'route-limits', 'shorten',
  'tracker', 'workspace-meter',
].map(s => 'test/' + s + '.test.mjs')];

// Real regression tests with public repair checks scored in isolation.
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
  const keys = ['SystemRoot', 'WINDIR', 'PATH', 'PATHEXT', 'ComSpec', 'LANG',
    'HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'TMP', 'TEMP', 'TMPDIR'];
  const env = { ...Object.fromEntries(keys.filter(k => process.env[k]).map(k => [k, process.env[k]])), NO_COLOR: '1' };
  let failures = 0;
  if (tests) {
    const cases = [];
    for (const example of tests) {
      const pass = await gradeCode(source, [example]);
      cases.push({ pass, example });
      if (!pass) failures++;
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
    '--test-reporter=./profiles/sample-reporter.mjs', '--test-reporter-destination=stderr', ...files],
  { cwd: root, encoding: 'utf8', windowsHide: true, env, timeout: 45000 });
  const total = (kind === 'focus' ? 6 : 144) + (tests?.length ?? 0) + Number(kind === 'mixed');
  if (result.error || result.status !== Number(!!failures)) {
    const failed = result.stdout?.split('\n').findIndex(s => s.startsWith('✖ '));
    throw new Error('Test exit ' + result.status + ', first failure line ' + failed);
  }
  const { stdout, stderr } = result;
  const lines = stdout.split('\n');
  let passes = 0;
  const kept = lines.flatMap(line => {
    if (!line.startsWith('✔ ') || ++passes <= 12) return [line];
    return passes === 13 ? ['ℹ APE hides further ordinary passes. Failures and totals remain visible.'] : [];
  });
  if (passes !== total - failures || kept.join('\n') !== stderr ||
      !stderr.includes('ℹ pass ' + (total - failures) + '\n') || !stderr.includes('ℹ fail ' + failures + '\n') ||
      !stderr.includes('ℹ tests ' + total + '\n') || kind === 'mixed' && !stderr.includes('Save should be enabled again')) {
    const mismatch = kept.findIndex((line, i) => line !== stderr.split('\n')[i]);
    throw new Error('Report mismatch at ' + mismatch + ', passes ' + passes + '/' + (total - failures));
  }
  const baseline = stable(stdout), optimized = stable(stderr);
  if (/[A-Za-z]:[\\/]|file:\/\/\/|\/(?:home|Users)\//.test(baseline)) throw new Error('Unexpected absolute path.');
  return { baseline, optimized, ok: !failures, passes, omitted: Math.max(0, passes - 12) };
}
