// Replay only the trusted, checked-in projects and revisions. Nothing is installed from npm.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { setupReporter } from '../../../reporter-setup.mjs';

const spec = ['--test', '--test-reporter=spec'];
const marker = 'APE regression · extra.mjs';
const env = { ...process.env, NO_COLOR: '1' };
for (const key of ['NODE_TEST_CONTEXT', 'NODE_OPTIONS', 'NODE_V8_COVERAGE', 'FORCE_COLOR']) delete env[key];

// Count the same text on repeat runs. Remove ANSI, use LF, replace the temporary
// root and its file URL with <project>, use / for file paths, zero both kinds
// of Node timing and trim trailing whitespace. Preserve escapes in test data.
function normalize(root, text) {
  return stripVTControlCharacters(text)
    .replaceAll('\r\n', '\n')
    .replaceAll(pathToFileURL(root).href, '<project>')
    .replaceAll(root.replaceAll('\\', '/'), '<project>')
    .replaceAll(root, '<project>')
    .replaceAll('<project>\\', '<project>/')
    .replace(/\(\d+(?:\.\d+)?ms\)/g, '(0ms)')
    .replace(/\bduration_ms \d+(?:\.\d+)?/g, 'duration_ms 0')
    .trimEnd();
}

function execute(root, args) {
  const grading = args.includes('independent.mjs');
  assert.equal(fs.existsSync(join(root, 'independent.mjs')), grading);
  const child = spawnSync(process.execPath, args, {
    cwd: root, env, encoding: 'utf8', windowsHide: true, timeout: 30000,
  });
  assert.ifError(child.error);
  assert.equal(child.signal, null);
  assert.equal(child.stderr, '');
  const text = normalize(root, child.stdout);
  assert.ok(child.status === 0 || child.status === 1, text);
  if (!grading) assert.doesNotMatch(text, /independent\.mjs/);
  return { passed: child.status === 0, text };
}

// The fixtures contain only ordinary top-level tests. Require a complete
// result even on failure so a broken runner cannot count as a rejected edit.
function failures(text, expected, compact = false) {
  if (compact && text.includes(expected + '/' + expected + ' passed')) return 0;
  const counts = {};
  for (const [, name, n] of text.matchAll(/^.*?\b(tests|pass|fail|cancelled|skipped|todo) (\d+)$/gm)) {
    assert.ok(!(name in counts), text);
    counts[name] = Number(n);
  }
  assert.equal(counts.tests, expected, text);
  assert.equal(counts.pass + counts.fail, expected, text);
  for (const key of ['cancelled', 'skipped', 'todo']) assert.equal(counts[key], 0, text);
  return counts.fail;
}

function plain(root, count, ...files) {
  const run = execute(root, [...spec, ...files]);
  const failed = failures(run.text, count);
  assert.equal(run.passed, failed === 0, run.text);
  return { ...run, failed };
}

function compare(root, language, revision, args) {
  const group = revision === 'subject' || revision === 'reference' ? 'cases' : 'edits';
  const source = new URL('./' + group + '/' + language + '/' + revision + '.mjs', import.meta.url);
  fs.copyFileSync(source, join(root, 'subject.mjs'));
  const focused = plain(root, 2, 'core.test.mjs');
  const both = plain(root, 5, 'core.test.mjs', 'extra.mjs');
  const installed = execute(root, args);
  const [first, ...rest] = installed.text.split(marker);
  assert.equal(rest.length, Number(focused.passed), installed.text);
  assert.equal(failures(first, 2, true), focused.failed, first);
  if (focused.passed) assert.equal(failures(rest[0], 3, true), both.failed, rest[0]);
  assert.equal(installed.passed, both.passed, installed.text);

  const grade = join(root, 'independent.mjs');
  fs.copyFileSync(new URL('./cases/' + language + '/independent.mjs', import.meta.url), grade);
  try {
    const independent = plain(root, 4, 'independent.mjs').passed;
    return {
      language, revision, independent, focused: focused.passed, both: both.passed,
      installed: installed.passed, ranExtra: rest.length === 1,
      focusedText: focused.text, bothText: both.text, installedText: installed.text,
    };
  } finally {
    fs.unlinkSync(grade);
  }
}

async function setup(root, ...mode) {
  const log = console.log;
  try {
    console.log = () => {};
    await setupReporter(['--target', root, ...mode, '--yes']);
  } finally {
    console.log = log;
  }
}

export async function replay() {
  const rows = [];
  const temp = fs.realpathSync(tmpdir());
  for (const language of ['en', 'es', 'fr']) {
    const root = fs.mkdtempSync(join(temp, 'ape-regression-'));
    const project = new URL('./cases/' + language + '/', import.meta.url);
    const manifest = join(root, 'package.json');
    const original = JSON.stringify({ scripts: { test: 'node --test core.test.mjs' } });
    try {
      fs.writeFileSync(manifest, original);
      fs.copyFileSync(new URL('core.mjs', project), join(root, 'core.test.mjs'));
      fs.copyFileSync(new URL('extra.mjs', project), join(root, 'extra.mjs'));
      await setup(root, '--regression', 'extra.mjs');
      try {
        const script = JSON.parse(fs.readFileSync(manifest, 'utf8')).scripts.test;
        assert.equal(script, 'node --test --test-reporter=./ape-reporter.mjs core.test.mjs');
        const args = script.split(' ').slice(1);
        for (const revision of ['subject', 'reference', '1', '2', '3', '4']) {
          rows.push(compare(root, language, revision, args));
        }
      } finally {
        await setup(root, '--undo');
        assert.equal(fs.readFileSync(manifest, 'utf8'), original);
      }
    } finally {
      assert.equal(dirname(fs.realpathSync(root)), temp);
      fs.rmSync(root, { recursive: true });
    }
  }
  return rows;
}
