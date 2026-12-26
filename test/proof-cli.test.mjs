import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = new URL('../examples/proof.mjs', import.meta.url);
const run = (...args) => invoke([fileURLToPath(script), ...args]);

function invoke(args, cwd) {
  const { error, signal, status, stdout, stderr } = spawnSync(process.execPath, args, {
    encoding: 'utf8', windowsHide: true, timeout: 10000, cwd, input: 'ignored private input',
  });
  assert.ifError(error);
  assert.equal(signal, null);
  assert.doesNotMatch(stdout + stderr, /private input/);
  return { status, out: stdout.replaceAll('\r\n', '\n').trimEnd(), err: stderr.trimEnd() };
}

const seen = 'Tool results seen by the simulated agent\n{"minutes":10,"repeats":3}\n';
function split(result, status) {
  assert.equal(result.status, status);
  assert.equal(result.err, '');
  const parts = result.out.split('\n\nTerminal receipt\n');
  assert.equal(parts.length, 2);
  assert.match(parts[0], /In-memory exercise · reminders\.json/);
  assert.ok(parts[0].includes(seen));
  assert.match(parts[1], /\nTest runs 2$/);
  return [parts[0].split(seen)[1], parts[1]];
}

test('default exercise adds both missing checks only to the terminal receipt', () => {
  const [tools, receipt] = split(run(), 0);
  assert.equal(tools, 'Saved.');
  assert.match(receipt, /^Host · Project tests \(before save\) FAIL\. 2 total, 1 passed, 1 failed,/);
  assert.match(receipt, /\nHost · Project tests \(after save\) PASS\. 2 total, 2 passed, 0 failed,/);
  assert.match(receipt, /Final settings {"minutes":15,"repeats":3}/);
});

test('the two requested checks replace all host work without changing their results', () => {
  const [tools, receipt] = split(run('--manual'), 0);
  assert.equal(tools, '1 passed, 1 failed.\nSaved.\n2 passed, 0 failed.');
  assert.equal(receipt, split(run(), 0)[1].replaceAll('Host ·', 'Manual ·'));
});

test('a successful save can still break a test in either mode', () => {
  const [tools, receipt] = split(run('--fail'), 1);
  assert.equal(tools, 'Saved.');
  assert.match(receipt, /Host · Project tests \(after save\) FAIL\. 2 total, 1 passed, 1 failed,/);
  assert.match(receipt, /Final settings {"minutes":15,"repeats":2}/);
  const [manual, report] = split(run('--manual', '--fail'), 1);
  assert.equal(manual, '1 passed, 1 failed.\nSaved.\n1 passed, 1 failed.');
  assert.equal(report, receipt.replaceAll('Host ·', 'Manual ·'));
});

test('help explains host integration and unsupported arguments do not start the exercise', () => {
  const help = run('--help');
  assert.equal(help.status, 0);
  assert.equal(help.err, '');
  assert.match(help.out, /profiles\/repair-proof\.mjs/);
  assert.match(help.out, /finish\(true\)/);
  assert.deepEqual(run('-h'), help);
  for (const args of [['--manual', '--manual'], ['--help', '--fail'], ['--check', 'private input'], ['example.js']]) {
    const result = run(...args);
    assert.equal(result.status, 2);
    assert.equal(result.out, '');
    assert.equal(result.err, help.out.split('\n')[0]);
  }
});

test('the exported dispatcher can run outside the project without reading or writing its reminder file', t => {
  const dir = mkdtempSync(join(tmpdir(), 'ape-proof-'));
  const file = join(dir, 'reminders.json');
  const prior = 'private input';
  writeFileSync(file, prior);
  t.after(() => { unlinkSync(file); rmdirSync(dir); });
  const source = 'import { main } from ' + JSON.stringify(script.href) + '; process.exitCode = await main(["--fail"]);';
  const result = invoke(['--input-type=module', '-e', source], dir);
  assert.deepEqual(result, run('--fail'));
  assert.deepEqual(readdirSync(dir), ['reminders.json']);
  assert.equal(readFileSync(file, 'utf8'), prior);
});
