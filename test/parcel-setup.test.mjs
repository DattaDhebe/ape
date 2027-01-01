import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

test('parcel setup supports private checks, independent targets and existing receipt owners', t => {
  const parent = realpathSync(tmpdir());
  const cwd = mkdtempSync(join(parent, 'ape-parcel-'));
  t.after(() => {
    assert.equal(dirname(realpathSync(cwd)), parent);
    rmSync(cwd, { recursive: true, maxRetries: 4 });
  });
  const file = join(cwd, 'paper.json');
  const source = '[{"sku":"AA-5709","dock":"M-88","crates":0,"bay":"L-75"}]';
  const request = 'What’s the dock for SKU number AA-5709 in paper.json? Only the code.';
  const setup = ['--file', 'paper.json', '--key', 'sku', '--fields', 'dock,crates,bay'];
  const undo = ['--undo', '--yes'];
  const check = ['--check', '--probe'];
  function run(status, args, input = '', installer = 'parcel') {
    const cli = fileURLToPath(new URL('../' + installer + '-setup.mjs', import.meta.url));
    const result = spawnSync(process.execPath, [cli, ...args], { cwd, input, encoding: 'utf8', windowsHide: true });
    assert.ifError(result.error);
    assert.equal(result.status, status, result.stderr);
    assert.doesNotMatch(result.stdout + result.stderr, /M-88|AA-5709|L-75/);
    return result.stdout.trim();
  }
  writeFileSync(file, source);
  for (const prev of ['row', 'field']) {
    run(0, [...setup, '--yes'], '', prev);
    run(1, undo);
    run(0, undo, '', prev);
  }
  for (const agent of ['claude', 'codex', 'both']) {
    const args = [...setup, '--agent', agent];
    assert.match(run(0, args), /Preview only/);
    assert.deepEqual(readdirSync(cwd), ['paper.json']);
    run(0, [...args, '--yes']);
    const receipt = JSON.parse(readFileSync(join(cwd, '.ape-row.json')));
    assert.equal(receipt.version, 3);
    assert.equal(receipt.agent, agent);
    assert.deepEqual(readFileSync(join(cwd, '.ape-row.mjs')), readFileSync(new URL('../profiles/parcel-hook.mjs', import.meta.url)));
    for (const client of ['codex', 'claude']) {
      assert.equal(readdirSync(cwd).includes('.' + client), agent === 'both' || client === agent);
    }
    assert.equal(run(0, check, request), 'Would add one public field.');
    assert.equal(run(0, check, 'Do not open the file. ' + request), 'Original request only.');
    run(1, undo, '', 'field');
    writeFileSync(file, source + '\n');
    run(1, check, request);
    run(0, undo);
    assert.deepEqual(readdirSync(cwd), ['paper.json']);
    assert.equal(readFileSync(file, 'utf8'), source + '\n');
    writeFileSync(file, source);
  }
});
