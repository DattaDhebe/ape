import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gradeCode } from '../code-grade.mjs';

const cli = fileURLToPath(new URL('../../../ape-entry.mjs', import.meta.url));
const fixture = new URL('./public.mjs', import.meta.url);
const marker = 'APE regression · extra.mjs';

function valid(tests, count) {
  return Array.isArray(tests) && tests.length === count && [...tests].every(t =>
    t && Object.hasOwn(t, 'input') && Object.hasOwn(t, 'expected') &&
    (t.preserveInput === undefined || typeof t.preserveInput === 'boolean') &&
    Object.keys(t).every(key => ['input', 'expected', 'preserveInput'].includes(key)));
}

async function score(source, tests) {
  if (!tests) return null;
  const cases = [];
  for (const example of tests) cases.push({ pass: await gradeCode(source, [example]), example });
  return cases;
}

function run(cwd, args, env, expected) {
  const child = spawnSync(process.execPath, args, {
    cwd, env, encoding: 'utf8', windowsHide: true, timeout: 30000,
  });
  if (child.error || child.signal || child.status !== expected || child.stderr) {
    throw new Error('Unexpected suite runner exit.');
  }
  return child.stdout;
}

function stable(root, output) {
  const text = output.replaceAll('\r\n', '\n')
    .replaceAll(pathToFileURL(root).href + '/', './')
    .replaceAll(root + '\\', './').replaceAll(root.replaceAll('\\', '/') + '/', './')
    .replace(/^([✔✖] .*) \(\d+(?:\.\d+)?ms\)$/gm, '$1 (time)')
    .replace(/^ℹ duration_ms \d+(?:\.\d+)?$/gm, 'ℹ duration_ms [elapsed]');
  if (/[A-Za-z]:[\\/]|file:\/\/\/|\/(?:home|Users|tmp|private|var)\//.test(text)) {
    throw new Error('Unexpected absolute path.');
  }
  return text;
}

// Check the actual Node trailer for each suite, including failures. A crash,
// partial run or lost assertion must never count as a rejected repair.
function verify(text, total, failures, compact) {
  const lines = text.split('\n');
  const passed = total - failures.length;
  const summary = compact && !failures.length ? [total + '/' + total + ' passed'] : [
    'tests ' + total, 'suites 0', 'pass ' + passed, 'fail ' + failures.length,
    'cancelled 0', 'skipped 0', 'todo 0', 'duration_ms [elapsed]',
  ];
  if (lines.filter(line => line.startsWith('✔ ')).length !== (compact ? 0 : passed) ||
      lines.filter(line => line.startsWith('ℹ ')).join('\n') !== summary.map(s => 'ℹ ' + s).join('\n') ||
      failures.some(({ example }) => !text.includes('Expected behavior for ' + JSON.stringify(example)))) {
    throw new Error('Unexpected suite report.');
  }
}

export async function render(arm, source, tests, extraTests) {
  const noncode = source === undefined && tests === undefined && extraTests === undefined;
  if (!['baseline', 'counts', 'optimized'].includes(arm) ||
      !noncode && (typeof source !== 'string' || !valid(tests, 2) || !valid(extraTests, 3))) {
    throw new Error('Invalid suite.');
  }
  const optimized = arm === 'optimized';
  const focused = await score(source, tests);
  const extra = !optimized || !focused?.some(c => !c.pass);
  const regression = extra ? await score(source, extraTests) : null;
  const failures = [...(focused ?? []), ...(regression ?? [])].filter(c => !c.pass);
  const passes = (extra ? 9 : 4) - failures.length;
  const ok = passes === 9;
  const temp = fs.realpathSync(tmpdir());
  const root = fs.mkdtempSync(join(temp, 'ape-suite-'));
  try {
    const env = { NO_COLOR: '1', SystemRoot: process.env.SystemRoot };
    const manifest = join(root, 'package.json');
    const files = ['--test-concurrency=1', 'core.test.mjs'];
    fs.writeFileSync(manifest, JSON.stringify({ scripts: { test: 'node --test ' + files.join(' ') } }), { flag: 'wx' });
    for (const name of ['core.test.mjs', 'extra.mjs']) {
      fs.copyFileSync(fixture, join(root, name), fs.constants.COPYFILE_EXCL);
    }
    const args = optimized ? ['--test', '--test-reporter=./ape-reporter.mjs', ...files] :
      ['--test', '--test-reporter=spec', ...files, 'extra.mjs'];
    if (optimized) {
      run(root, [cli, 'reporter', '--regression', 'extra.mjs', '--yes'], env, 0);
      if (JSON.parse(fs.readFileSync(manifest, 'utf8')).scripts.test !== 'node ' + args.join(' ')) {
        throw new Error('Unexpected installed test command.');
      }
    }
    env.APE_FOCUSED = JSON.stringify(focused);
    if (extra) env.APE_EXTRA = JSON.stringify(regression);
    const text = stable(root, run(root, args, env, Number(!ok)));
    if (optimized) {
      const parts = text.split(marker);
      if (parts.length !== 1 + Number(extra) || text.includes('APE regression skipped.') !== !extra ||
          text.includes('APE regression failed or incomplete.') !== (extra && !ok)) {
        throw new Error('Unexpected regression selection.');
      }
      verify(parts[0], 4, extra ? [] : failures, true);
      if (extra) verify(parts[1], 5, failures, true);
    } else {
      verify(text, 9, failures, false);
    }
    return { text, ok, passes, extra };
  } finally {
    if (dirname(root) !== temp || fs.realpathSync(root) !== root) throw new Error('Unexpected suite directory.');
    fs.rmSync(root, { recursive: true, maxRetries: 3 });
  }
}
