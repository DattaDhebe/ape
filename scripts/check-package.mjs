// Verify a freshly unpacked npm archive from a directory outside the checkout.
// No client, model or network access required.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile, cp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

if (process.argv.length !== 3) throw new Error('Expected the directory of an unpacked archive.');
const src = resolve(process.argv[2]);
const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const allowed = [...manifest.files, 'package.json', 'LICENSE', 'README.md'];
const entries = await readdir(src, { recursive: true, withFileTypes: true });
const files = [];
for (const entry of entries) {
  if (entry.isDirectory()) continue;
  assert.ok(entry.isFile(), 'Unexpected link or special file');
  files.push(join(entry.parentPath, entry.name).slice(src.length + 1).split(sep).join('/'));
}
assert.deepEqual(files.sort(), allowed.sort());
assert.ok(!files.some(file => /(^|\/)\.|\.local\.|\.jsonl$|node_modules/.test(file)));
const dir = await mkdtemp(join(tmpdir(), 'ape-package-'));
try {
  const root = join(dir, 'package');
  await cp(src, root, { recursive: true });
  assert.equal(manifest.bin.ape, manifest.bin['agent-prompt-engineer']);
  const cli = join(root, manifest.bin['agent-prompt-engineer']);
  const cwd = await mkdtemp(join(dir, 'new project-'));
  // Prove the packed installer needs no source checkout or persistent npx cache.
  {
    const cwd = await mkdtemp(join(dir, 'nearby-'));
    const hints = (...args) => execFileSync(process.execPath, [cli, 'setup', '--on-demand', ...args],
      { cwd, encoding: 'utf8', windowsHide: true });
    assert.match(hints(), /Preview only/);
    await writeFile(join(cwd, 'rate.py'), 'value = 42\n');
    await writeFile(join(cwd, 'test_rate.py'), 'assert True\n');
    hints('--yes');
    hints('--check');
    const file = join(cwd, 'rate.py');
    const notice = execFileSync(process.execPath, ['--permission', '--allow-fs-read=' + cwd, join(cwd, '.ape-sibling.mjs')], {
      cwd, encoding: 'utf8', windowsHide: true,
      input: JSON.stringify({ cwd, hook_event_name: 'PostToolUse', tool_name: 'Write', tool_use_id: 'test',
        tool_input: { file_path: file, content: 'value = 42\n' },
        tool_response: { type: 'update', userModified: false, filePath: file, content: 'value = 42\n', originalFile: 'value = 1\n' } }),
    });
    assert.match(JSON.parse(notice).hookSpecificOutput.additionalContext, /prefix test_/);
    hints('--undo', '--yes');
    assert.deepEqual((await readdir(cwd)).sort(), ['rate.py', 'test_rate.py']);
  }
  const meter = (args, input) => execFileSync(process.execPath, [cli, 'savings', ...args], {
    cwd, input, encoding: 'utf8', windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, HOME: dir, USERPROFILE: dir },
  });
  meter(['enable']);
  const charge = '{"input":100,"output":20,"cacheRead":5,"cacheWrite":0}\n';
  assert.equal(meter(['--from', 'usage'], charge), charge);
  const snapshot = JSON.parse(meter(['--json']));
  assert.equal(snapshot.periods.session.tokens, 125);
  assert.equal(snapshot.periods.month.apeSavings, null);
  assert.equal(snapshot.periods.week.spend, 0.0001805);
  meter(['disable']);
  meter(['clear', '--yes']);
  const demo = join(root, manifest.bin['ape-practice']);
  const proof = join(root, manifest.bin['ape-proof']);
  assert.equal(execFileSync(process.execPath, [cli, 'proof'], { cwd, encoding: 'utf8', windowsHide: true }),
    execFileSync(process.execPath, [proof], { cwd, encoding: 'utf8', windowsHide: true }));
  const proofDemo = (...args) => execFileSync(process.execPath, [proof, ...args], { cwd, encoding: 'utf8', windowsHide: true });
  assert.match(proofDemo(), /Host · Project tests \(before save\) FAIL[\s\S]+Host · Project tests \(after save\) PASS/);
  assert.match(proofDemo('--manual'), /Manual · Project tests \(after save\) PASS/);
  assert.match(proofDemo('run', '--help'), /--target .*--test .*--yes/);
  const proofProject = await mkdtemp(join(dir, 'proof-'));
  execFileSync('git', ['init', '--quiet'], { cwd: proofProject, windowsHide: true });
  await writeFile(join(proofProject, 'package.json'), '{"name":"test","version":"0.1","private":true}');
  {
    const fields = (request, args = []) => spawnSync(process.execPath, [
      cli, 'fields', '--file', 'package.json', '--yes', ...args,
    ], { cwd: proofProject, encoding: 'utf8', input: request, windowsHide: true });
    const answer = fields('What are name and version in package.json? Just give me those fields as JSON.');
    assert.equal(answer.status, 0, answer.stderr);
    assert.equal(answer.stdout.trim(), '{"name":"test","version":"0.1"}');
    const fallback = 'In package.json change the version.\n\nKeep the name.';
    const relayed = fields(fallback, ['--', process.execPath, '-e', 'process.stdin.pipe(process.stdout)']);
    assert.equal(relayed.status, 0, relayed.stderr);
    assert.equal(relayed.stdout, fallback);
    await writeFile(join(proofProject, 'fleet.json'), '[{"id":"V7","seats":6},{"id":"V8","seats":0}]');
    const session = 'Object.defineProperty(process.stdin,"isTTY",{value:true});' +
      'process.argv.splice(1,0,"ape");await import(' + JSON.stringify(pathToFileURL(cli).href) + ')';
    const repeat = spawnSync(process.execPath, ['--input-type=module', '-e', session, '--',
      'fields', '--repeat', '--file', 'fleet.json', '--yes'], {
      cwd: proofProject, encoding: 'utf8', windowsHide: true,
      input: 'Busca V7 en fleet.json y dame seats como JSON.\napprove\nBusca V8 en fleet.json y dame seats como JSON.\n/exit\n',
    });
    assert.equal(repeat.status, 0, repeat.stderr);
    assert.equal(repeat.stdout.trim(), '{"seats":6}\n{"seats":0}');
  }
  await writeFile(join(proofProject, 'item.txt'), 'before');
  await writeFile(join(proofProject, 'checks.mjs'), [
    "import test from 'node:test';",
    "import assert from 'node:assert/strict';",
    "import { readFileSync } from 'node:fs';",
    "test('one edit', () => assert.equal(readFileSync('item.txt', 'utf8'), 'after'));",
  ].join('\n'));
  const tested = spawnSync(process.execPath, [proof, 'run', '--target', 'item.txt', '--test', 'checks.mjs',
    '--require-failure', '--guard', 'package.json', '--yes', '--', process.execPath, '-e', "require('node:fs').writeFileSync('item.txt', 'after')"],
    { cwd: proofProject, encoding: 'utf8', windowsHide: true });
  assert.ifError(tested.error);
  assert.equal(tested.status, 0, tested.stderr);
  assert.match(tested.stderr, /before save\) FAIL\. 1 total[\s\S]+after save\) PASS\. 1 total/);
  const skipped = spawnSync(process.execPath, [proof, 'run', '--target', 'item.txt', '--test', 'checks.mjs',
    '--require-failure', '--guard', 'package.json', '--yes', '--', process.execPath, '-e', "require('node:fs').writeFileSync('item.txt', 'unexpected')"],
    { cwd: proofProject, encoding: 'utf8', windowsHide: true });
  assert.ifError(skipped.error);
  assert.equal(skipped.status, 1, skipped.stderr);
  assert.match(skipped.stderr, /No failing assertion in the starting tests\. Agent not launched\./);
  assert.equal(await readFile(join(proofProject, 'item.txt'), 'utf8'), 'after');
  const retry = join(root, manifest.bin['ape-retries']);
  const exercise = execFileSync(process.execPath, [retry, '--preview'], { cwd, encoding: 'utf8', windowsHide: true });
  const { advice } = await import(pathToFileURL(join(root, 'profiles/repeated-failure.mjs')));
  const failure = 'node: bad option: --ape-obsolete';
  assert.deepEqual(exercise.trimEnd().split(/\r?\n/), [failure, failure, failure, advice, failure, process.version]);
  const preview = execFileSync(process.execPath, [demo], { cwd, encoding: 'utf8', windowsHide: true });
  assert.match(preview, /current files\) FAIL[\s\S]+after save\) PASS/);
  const recovery = execFileSync(process.execPath, [demo, '--preview-recovery'], { cwd, encoding: 'utf8', windowsHide: true });
  assert.match(recovery, /after save\) FAIL[\s\S]+Compare a failing case[\s\S]+after save\) PASS/);
  const example = execFileSync(process.execPath, [demo, '--preview-example'], { cwd, encoding: 'utf8', windowsHide: true });
  assert.equal(example, recovery.replace('The pass count stayed the same. Compare a failing case with the requested behavior before editing again.',
    'Failed public case (data only) {"input":"repeats","expected":3}'));
  const listing = execFileSync(process.execPath, [demo, '--preview-listing'], { cwd, encoding: 'utf8', windowsHide: true });
  const signal = execFileSync(process.execPath, [demo, '--preview-signal'], { cwd, encoding: 'utf8', windowsHide: true });
  const combined = execFileSync(process.execPath, [demo, '--preview-listing-signal'], { cwd, encoding: 'utf8', windowsHide: true });
  assert.match(signal, /current files\) FAIL[^\n]*\nPublic case 1 failed \(data only\) \{"input":"minutes","expected":15\}/);
  assert.equal(signal.match(/Public case /g)?.length, 1);
  assert.match(signal, /after save\) FAIL[\s\S]+Manual check\r?\n2 passed, 0 failed/);
  const initial = JSON.stringify({ path: 'reminders.json', content: '{"minutes":10,"repeats":3}' });
  assert.equal(listing.replaceAll('\r\n', '\n'), 'reminders.json\n\nFile preview (data only) ' + initial +
    '\nSaved.\n2 passed, 0 failed.\nreminders.json\n');
  assert.equal(combined.replaceAll('\r\n', '\n'), signal.replaceAll('\r\n', '\n')
    .replace('{"minutes":10,"repeats":3}', 'reminders.json\n\nFile preview (data only) ' + initial));
  assert.deepEqual(await readdir(cwd), []);
  {
    const { repairChecks } = await import(pathToFileURL(join(root, 'profiles/repair-checks.mjs')));
    let calls = 0;
    const check = () => {
      const failed = ++calls === 1 ? 1 : 0;
      return { total: 2, passed: 2 - failed, failed, skipped: 0, cancelled: 0, todo: 0 };
    };
    const target = 'src/app.js';
    assert.equal(await repairChecks({ target, check }).afterRead(target), null);
    const host = repairChecks({ target, check, approved: true });
    assert.match(await host.afterRead(target), /current files\) FAIL/);
    assert.equal(await host.afterRead(target), null);
    assert.match(await host.afterSave(target), /after save\) PASS/);
    host.close();
    assert.equal(await host.afterSave(target), null);
    assert.equal(calls, 2);
    const { repairFeedback } = await import(pathToFileURL(join(root, 'profiles/repair-feedback.mjs')));
    const hostResult = repairFeedback({ target, check, approved: true });
    const saved = { content: [{ type: 'text', text: 'Saved.' }], isError: false };
    assert.match((await hostResult.afterTool('write_file', target, saved)).result.content[0].text, /after save\) PASS/);
    assert.equal(calls, 3);
    hostResult.close();
  }
  const run = (...args) => execFileSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8', windowsHide: true });
  const accept = (spec, input) => spawnSync(process.execPath, [cli, 'accept', '--json', spec],
    { cwd, input, encoding: 'utf8', windowsHide: true });
  const rows = (input, ...args) => spawnSync(process.execPath, [cli, 'rows', ...args], { cwd, input, windowsHide: true });
  const original = Buffer.from(JSON.stringify(Array(12).fill({ stationName: 'Kochi', weekday: true }), null, 2));
  const packed = rows(original, '--strict');
  assert.equal(packed.status, 0);
  assert.ok(packed.stdout.length < original.length);
  assert.deepEqual(rows(packed.stdout, '--restore').stdout, original);
  assert.deepEqual(rows(Buffer.from([254, 255, 0])).stdout, Buffer.from([254, 255, 0]));
  assert.equal(rows(original, '--restore').status, 1);
  const accepted = accept('city:string', '\x60\x60\x60json\n{"city":"Pune"}\n\x60\x60\x60');
  assert.equal(accepted.status, 0);
  assert.equal(accepted.stdout, '{"city":"Pune"}');
  const nestedReply = '{"pays":["Pérou","日本"]}';
  const object = spawnSync(process.execPath, [cli, 'accept', '--object'], {
    cwd, encoding: 'utf8', windowsHide: true, input: '\x60\x60\x60json\n' + nestedReply + '\n\x60\x60\x60',
  });
  assert.equal(object.status, 0, object.stderr);
  assert.equal(object.stdout, nestedReply);
  for (const [mode, spec, input, expected] of [
    ['--label', 'दोष/ठीक', '**ठीक**', 'ठीक'],
    ['--id', 'PK-/4/NONE', 'PK-0030\r\n', 'PK-0030'],
    ['--id', 'PK-/4/NONE', 'PK-30', ''],
  ]) {
    const checked = spawnSync(process.execPath, [cli, 'accept', mode, spec],
      { cwd, input, encoding: 'utf8', windowsHide: true });
    assert.equal(checked.status, expected ? 0 : 1);
    assert.equal(checked.stdout, expected);
  }
  const prose = (spec, input) => spawnSync(process.execPath, [cli, 'accept', '--words', spec],
    { cwd, input, encoding: 'utf8', windowsHide: true });
  const originalText = 'Library doors open at nine.\r\n';
  const validProse = prose('4-5', originalText);
  assert.equal(validProse.status, 0);
  assert.equal(validProse.stdout, originalText);
  for (const [range, expected] of [['2-3', 1], ['bad', 2]]) {
    const answer = prose(range, originalText);
    assert.equal(answer.status, expected);
    assert.equal(answer.stdout, '');
    assert.doesNotMatch(answer.stderr, /Library doors/);
  }
  const ticket = 'start:time,queue:enum/billing/login/other';
  const correct = '{"start":"09:15","queue":"billing"}';
  assert.equal(accept(ticket, '\x60\x60\x60json\n' + correct + '\n\x60\x60\x60').stdout, correct);
  for (const invalid of [correct.replace('09:15', '24:15'), correct.replace('billing', 'sales')]) {
    const failed = accept(ticket, invalid);
    assert.equal(failed.status, 1);
    assert.equal(failed.stdout, '');
  }
  for (const [spec, status] of [['city:integer', 1], ['city:unknown', 2]]) {
    const result = accept(spec, '{"city":"Pune"}');
    assert.equal(result.status, status);
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /Pune/);
  }
  assert.match(run('ask', '--help'), /ask codex\|claude \[--full\] \[--4b\] \[--track\]/);
  for (const client of ['codex', 'claude']) {
    const piped = spawnSync(process.execPath, [cli, 'ask', client, '--4b', '--track', '--reuse'],
      { cwd, input: 'Example text', encoding: 'utf8', windowsHide: true });
    assert.equal(piped.status, 1);
    assert.equal(piped.stdout, '');
    assert.match(piped.stderr, /requires an interactive terminal/);
    assert.doesNotMatch(piped.stderr, /Example text/);
  }
  const coding = run('setup', '--print').trim();
  assert.equal(coding, (await readFile(join(root, 'profiles/coding.md'), 'utf8')).trim());
  run('setup', '--agent', 'all', '--dry-run');
  assert.deepEqual(await readdir(cwd), []);
  assert.match(run('setup', '--help'), /--yes --verify/);
  const verified = run('setup', '--agent', 'all', '--yes', '--verify');
  assert.match(verified, /^Project files verified for all in /);
  assert.ok(!verified.includes(coding));
  run('setup', '--check');
  for (const name of ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', '.github/copilot-instructions.md']) {
    assert.equal((await readFile(join(cwd, name), 'utf8')).trim(), coding);
  }
  {
    const { automaticPolicy } = await import(pathToFileURL(join(root, 'ask.mjs')));
    const request = 'A shop sold 8 pears. Return only a JSON object with keys item and count. Use the plural item name and a numeric count.';
    const turn = { cwd, request, agent: 'claude', version: '2.1.351 (Claude Code)', cold: true };
    assert.equal((await automaticPolicy(turn))?.profile, 'coding');
    assert.equal(await automaticPolicy({ ...turn, cold: false }), null);
    assert.equal(await automaticPolicy({ ...turn, agent: 'codex', version: 'codex-cli 0.177.4' }), null);
    await writeFile(join(root, 'eval/agent/installed/results.json'), '{}\n');
    assert.equal(await automaticPolicy(turn), null);
  }
  run('setup', '--undo', '--yes');
  assert.deepEqual(await readdir(cwd), []);
  {
    const project = await mkdtemp(join(dir, 'scope-'));
    execFileSync('git', ['init', '--quiet', '--template=', '--initial-branch=main'], { cwd: project, windowsHide: true });
    const guide = 'Keep every ID.\n\n## Optional reference (./shop)\nSample cat collar.\n## End optional reference';
    await mkdir(join(project, 'shop'));
    await writeFile(join(project, 'AGENTS.md'), guide);
    const scope = (...args) => run('scope', '--target', project, '--agent', 'codex', ...args);
    assert.match(scope(), /Preview only/);
    scope('--yes');
    scope('--check');
    assert.equal(await readFile(join(project, 'shop', 'AGENTS.md'), 'utf8'), guide.slice(guide.indexOf('##')) + '\n');
    scope('--undo', '--yes');
    assert.equal(await readFile(join(project, 'AGENTS.md'), 'utf8'), guide);
    assert.deepEqual(await readdir(join(project, 'shop')), []);
    const before = 'Keep every ID.\n\n## Examples\n' + 'An old record.\n'.repeat(64);
    await writeFile(join(project, 'AGENTS.md'), before);
    const defer = (...args) => run('defer', '--target', project, '--agent', 'codex', ...args);
    assert.match(defer(), /1\. lines 3-/);
    const id = defer('--sections', '1').match(/--apply ([0-9a-f]{64})/)[1];
    defer('--sections', '1', '--apply', id);
    assert.match(defer('--check'), /Verified deferred/);
    assert.equal(await readFile(join(project, 'ape-ref-1.md'), 'utf8'), before.slice(before.indexOf('##')));
    defer('--undo', '--yes');
    assert.equal(await readFile(join(project, 'AGENTS.md'), 'utf8'), before);
  }
  const nested = await mkdtemp(join(dir, 'nested-'));
  await mkdir(join(nested, '.git', 'objects'), { recursive: true });
  await writeFile(join(nested, '.git', 'HEAD'), 'ref: refs/heads/main\n');
  const child = await mkdtemp(join(nested, 'child-'));
  run('setup', '--target', nested, '--agent', 'both', '--yes');
  assert.match(run('setup', '--target', child, '--agent', 'both', '--yes'), /Reusing the Git root/);
  run('setup', '--target', child, '--agent', 'both', '--check');
  assert.deepEqual(await readdir(child), []);
  for (const client of ['.codex', '.claude']) {
    await mkdir(join(nested, client, 'skills'), { recursive: true });
  }
  const scopedSetup = ['setup', '--target', child, '--agent', 'both'];
  assert.match(run(...scopedSetup, '--yes'), /parent folder rule for codex and claude/);
  run(...scopedSetup, '--check');
  assert.deepEqual(await readdir(child), []);
  await writeFile(join(child, 'AGENTS.md'), coding + '\n\n' + coding);
  const duplicate = spawnSync(process.execPath, [cli, 'setup', '--target', child, '--agent', 'codex', '--check'],
    { cwd, encoding: 'utf8', windowsHide: true });
  assert.equal(duplicate.status, 1);
  assert.match(duplicate.stderr, /2 active APE rules on lines 1, 3/);
  const failed = spawnSync(process.execPath, [cli, 'setup', '--target', child, '--agent', 'both', '--local', '--yes', '--verify'],
    { cwd, encoding: 'utf8', windowsHide: true });
  assert.equal(failed.status, 1);
  assert.equal(failed.stdout, '');
  assert.match(failed.stderr, /2 active APE rules on lines 1, 3/);
  assert.match(failed.stderr, /stopped before writing/);
  assert.deepEqual(await readdir(child), ['AGENTS.md']);
  assert.equal(await readFile(join(child, 'AGENTS.md'), 'utf8'), coding + '\n\n' + coding);
  const packageFile = join(cwd, 'package.json');
  const plain = '{"scripts":{"test":"node --test"}}\n';
  await writeFile(packageFile, plain);
  run('reporter');
  assert.deepEqual(await readdir(cwd), ['package.json']);
  assert.equal(await readFile(packageFile, 'utf8'), plain);
  run('reporter', '--yes');
  run('reporter', '--check');
  assert.equal(JSON.parse(await readFile(packageFile, 'utf8')).scripts.test,
    'node --test --test-reporter=./ape-reporter.mjs');
  assert.deepEqual(await readFile(join(cwd, 'ape-reporter.mjs')),
    await readFile(new URL('../docs/reporter/reporter.mjs', import.meta.url)));
  run('reporter', '--undo', '--yes');
  assert.deepEqual(await readdir(cwd), ['package.json']);
  assert.equal(await readFile(packageFile, 'utf8'), plain);
  assert.match(run('reporter', '--sample'), /first 12 ordinary passes/);
  assert.deepEqual(await readdir(cwd), ['package.json']);
  run('reporter', '--sample', '--yes');
  assert.match(run('reporter', '--check'), /first 12 ordinary passes/);
  assert.equal(JSON.parse(await readFile(packageFile, 'utf8')).scripts.test,
    'node --test --test-reporter=./ape-reporter.mjs');
  run('reporter', '--undo', '--yes');
  assert.deepEqual(await readdir(cwd), ['package.json']);
  assert.equal(await readFile(packageFile, 'utf8'), plain);
  const selection = ' --test-concurrency=2 test/*.test.js lib/ui.spec.mjs';
  const scoped = plain.replace('node --test', 'node --test' + selection);
  await writeFile(packageFile, scoped);
  run('reporter', '--yes');
  run('reporter', '--check');
  assert.equal(JSON.parse(await readFile(packageFile, 'utf8')).scripts.test,
    'node --test --test-reporter=./ape-reporter.mjs' + selection);
  run('reporter', '--undo', '--yes');
  assert.deepEqual(await readdir(cwd), ['package.json']);
  assert.equal(await readFile(packageFile, 'utf8'), scoped);
  // Ensure the bundled reporter works in an ordinary project without APE.
  await writeFile(packageFile, plain);
  await writeFile(join(cwd, 'receipt.test.mjs'), "import test from 'node:test';test('receipt', () => {});");
  await writeFile(join(cwd, 'extra.mjs'), "import test from 'node:test';test('refund', () => {throw Error('bad tax')});");
  run('reporter', '--regression', 'extra.mjs', '--yes');
  assert.match(run('reporter', '--check'), /Verified regression/);
  const configured = JSON.parse(await readFile(packageFile, 'utf8')).scripts.test;
  const clean = { ...process.env };
  delete clean.NODE_TEST_CONTEXT;
  delete clean.NODE_OPTIONS;
  const checked = spawnSync(process.execPath, configured.split(' ').slice(1),
    { cwd, env: clean, encoding: 'utf8', windowsHide: true, timeout: 30000 });
  assert.ifError(checked.error);
  assert.equal(checked.status, 1, checked.stderr);
  assert.match(checked.stdout, /APE regression · extra.mjs[\s\S]*bad tax/);
  run('reporter', '--undo', '--yes');
  assert.equal(await readFile(packageFile, 'utf8'), plain);
  // Exercise package resolution using the README's project command.
  const project = await mkdtemp(join(dir, 'node tests-'));
  const modules = join(project, 'node_modules');
  await mkdir(modules);
  await cp(src, join(modules, manifest.name), { recursive: true });
  const sample = join(project, 'example.test.mjs');
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  for (const broken of [false, true]) {
    await writeFile(sample, "import test from 'node:test';\n" +
      "test('ordinary success', () => {});\n" + (broken ? "test('payment error', () => {throw Error('bad total')});\n" : ''));
    const trial = spawnSync(process.execPath, ['--test', '--test-reporter=agent-prompt-engineer/reporter.mjs'],
      { cwd: project, encoding: 'utf8', env, windowsHide: true, timeout: 30000 });
    assert.ifError(trial.error);
    assert.equal(trial.status, Number(broken), trial.stderr);
    assert.doesNotMatch(trial.stdout, /ordinary success/);
    assert.match(trial.stdout, /pass 1/);
    if (broken) assert.match(trial.stdout, /bad total/);
  }
  const existing = await mkdtemp(join(dir, 'existing project-'));
  const guide = join(existing, 'AGENTS.md');
  const before = Buffer.from('Project rules\r\nKeep user-visible names intact.');
  await writeFile(guide, before);
  run('--target', existing, '--merge', '--dry-run');
  assert.deepEqual(await readFile(guide), before);
  run('--target', existing, '--merge');
  run('--target', existing, '--check');
  assert.ok((await readFile(guide)).subarray(0, before.length).equals(before));
  run('--target', existing, '--undo-merge');
  assert.deepEqual(await readdir(existing), ['AGENTS.md']);
  assert.deepEqual(await readFile(guide), before);
  run('--target', '.');
  run('--target', '.', '--check');
  const { automaticPolicy, deliver } = await import(pathToFileURL(join(root, 'ask.mjs')));
  const { agents } = JSON.parse(await readFile(join(root, 'eval/agent/plan.json'), 'utf8'));
  const request = 'Extract the city as a raw JSON object with key city. The location is Pune.';
  const answer = '```json\n{"city":"Pune"}\n```';
  for (const [agent, version] of Object.entries(agents)) {
    const policy = await automaticPolicy({ agent, version, request, cwd });
    assert.ok(policy, 'Missing or unverifiable packaged evidence for ' + agent);
    const software = 'Fix the API so its response is only a JSON object with keys city and country.';
    assert.equal(await automaticPolicy({ agent, version, request: software, cwd }), null);
    const call = { topic: null, tools: policy.toolsHash, guide: policy.guide, developerParts: policy.developerParts };
    const result = { answer, call, runtime: policy.runtime, input: 5200, cacheRead: 0, output: 22, cacheWrite: 0, extraCost: 0 };
    assert.deepEqual(deliver(policy, request, result, [{ digest: policy.runtime.digest, context_length: 12288 }]),
      { text: '{"city":"Pune"}', eligible: true });
    const duplicate = answer.replace('"Pune"', '"Pune","city":"Delhi"');
    assert.equal(deliver(policy, request, { ...result, answer: duplicate },
      [{ digest: policy.runtime.digest, context_length: 12288 }]).text, duplicate);
  }
  // Modify only a private copy, leaving both the checkout and input archive unchanged.
  await writeFile(join(root, 'eval/agent/automatic/results.json'), '{}\n');
  for (const [agent, version] of Object.entries(agents)) {
    const policy = await automaticPolicy({ agent, version, request, cwd });
    assert.equal(policy, null);
    assert.deepEqual(deliver(policy, request, { answer }, []), { text: answer, eligible: false });
  }
  console.log('Verified', files.length, 'package files, both project policies and fallback on changed evidence.');
} finally {
  await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
