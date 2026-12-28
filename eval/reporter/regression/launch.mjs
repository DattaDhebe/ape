// Reuse the published revisions. A marker stands in for the agent and
// deliberately exits early. Neither launching nor declining is a repair.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withProject } from '../../../scripts/check-setup.mjs';

const proof = fileURLToPath(new URL('../../../proof.mjs', import.meta.url));
const csv = new URL('../../../docs/reporter/regression.csv', import.meta.url);
const [header, ...rows] = (await readFile(csv, 'utf8')).trimEnd().split(/\r?\n/);
assert.ok(header.startsWith('language,revision,independent,focused,both,'));
assert.equal(rows.length, 18);

function run(options, args) {
  const child = spawnSync(process.execPath, args, {
    ...options, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', timeout: 40000,
  });
  assert.ifError(child.error);
  assert.equal(child.signal, null);
  return child;
}

function launch(options, test, ...flags) {
  const { status, stdout, stderr } = run(options, [proof, 'run', '--target', 'subject.mjs', '--test', test,
    ...flags, '--yes', '--', process.execPath, '-e', "console.log('LAUNCHED'); process.exitCode = 77;"]);
  if (status === 77) {
    assert.equal(stdout.trim(), 'LAUNCHED');
    assert.equal(stderr.trim(), 'Agent did not complete successfully. No final test run.');
    return true;
  }
  assert.equal(status, 1, stderr);
  assert.equal(stdout, '');
  assert.equal(stderr.trim(), 'No failing assertion in the starting tests. Agent not launched.');
  return false;
}

// Run the independent cases only after all three launch decisions.
function grade(options) {
  const { status, stdout, stderr } = run(options, ['--test', '--test-reporter=tap', 'independent.mjs']);
  assert.equal(stderr, '');
  const trailer = /\n1\.\.4\n# tests 4\n# suites 0\n# pass (\d+)\n# fail (\d+)\n# cancelled 0\n# skipped 0\n# todo 0\n# duration_ms [\d.]+\n$/;
  const summary = trailer.exec(stdout.replaceAll('\r\n', '\n'));
  assert.ok(summary, stdout);
  const [, passed, failed] = summary.map(Number);
  assert.equal(passed + failed, 4);
  assert.equal(status, Number(failed > 0));
  return passed === 4;
}

const results = [];
for (const language of ['en', 'es', 'fr']) {
  for (const revision of ['subject', 'reference', '1', '2', '3', '4']) {
    const project = new URL('./cases/' + language + '/', import.meta.url);
    const source = /^\d$/.test(revision) ? new URL('./edits/' + language + '/', import.meta.url) : project;
    const original = await readFile(new URL(revision + '.mjs', source));
    await withProject(async ({ cwd, options }) => {
      const target = join(cwd, 'subject.mjs');
      await writeFile(target, original);
      for (const file of ['core.mjs', 'extra.mjs']) await copyFile(new URL(file, project), join(cwd, file));
      await writeFile(join(cwd, 'both.mjs'), "import './core.mjs';\nimport './extra.mjs';\n");
      const before = launch(options, 'core.mjs', '--before');
      const focused = launch(options, 'core.mjs', '--require-failure');
      const both = launch(options, 'both.mjs', '--require-failure', '--guard', 'core.mjs', '--guard', 'extra.mjs');
      assert.equal(before, true);
      assert.deepEqual(await readFile(target), original);
      await copyFile(new URL('independent.mjs', project), join(cwd, 'independent.mjs'));
      const independent = grade(options);
      // The published CSV records public passes. Strict mode launches on failure.
      assert.deepEqual(rows[results.length].split(',').slice(0, 5),
        [language, revision, Number(independent), Number(!focused), Number(!both)].map(String));
      results.push({ language, revision, before, focused, both, independent });
    });
  }
}

for (const mode of ['before', 'focused', 'both']) {
  const launched = results.filter(row => row[mode]).length;
  const skipped = results.filter(row => !row[mode]);
  const missed = skipped.filter(row => !row.independent).map(row => row.language + '/' + row.revision);
  console.log(mode, JSON.stringify({ launched, skipped: skipped.length,
    skippedIndependentPasses: skipped.length - missed.length, skippedIndependentFailures: missed }));
}
