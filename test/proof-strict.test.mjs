import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, linkSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { withProject } from '../scripts/check-setup.mjs';

const cli = fileURLToPath(new URL('../ape-entry.mjs', import.meta.url));
const strict = '--require-failure';
const guards = ['--guard', 'helper.mjs', '--guard=expected.json'];
const regression = ['--regression', 'extra.mjs'];
const edit = `const fs = require('node:fs');
fs.appendFileSync('runs', 'agent\\n');
fs.writeFileSync('price.mjs', 'export const price = 10;');
console.log('unchanged reply');`;
const setup = `import { describe, test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { price } from './price.mjs';
import { check } from './helper.mjs';
const expected = JSON.parse(fs.readFileSync('expected.json'));
fs.appendFileSync('runs', price + '\\n');
console.log('PRIVATE LOG');
`;
const failure = "test('PRIVATE CASE', () => check(price, expected));\n";
const suite = setup + failure;
const helper = "import assert from 'node:assert/strict'; export const check = (a, b) => assert.equal(a, b);";

function trial(work) {
  return withProject(({ cwd, options }) => {
    const path = name => join(cwd, name);
    const put = (name, contents) => writeFileSync(path(name), contents);
    const runs = () => existsSync(path('runs')) ? readFileSync(path('runs'), 'utf8') : '';
    put('price.mjs', 'export const price = 9;');
    put('helper.mjs', helper);
    put('expected.json', '10');
    put('suite.mjs', suite);
    put('extra.mjs', setup + "test('PRIVATE REGRESSION', () => assert.ok(price > 0));");
    function call(code, program, ...flags) {
      const result = spawnSync(process.execPath, [cli, 'proof', 'run', '--target', 'price.mjs', '--test', 'suite.mjs',
        ...flags, '--', process.execPath, '-e', program], {
        ...options, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', timeout: 40000,
      });
      assert.ifError(result.error);
      const out = result.stdout.replaceAll('\r\n', '\n');
      const err = result.stderr.replaceAll('\r\n', '\n');
      assert.equal(result.status, code, 'Unexpected exit ' + result.status + '\n' + out + err);
      assert.doesNotMatch(out + err, /PRIVATE|node:internal|ERR_ASSERTION|APE-PROOF/);
      return { out, err };
    }
    const run = (code, program = edit, ...flags) => call(code, program, '--yes', ...flags);
    return work({ call, run, runs, put, path });
  });
}

test('preview names all guards and strict requirements without running code or printing arguments', () =>
  trial(({ call, runs }) => {
    const { out, err } = call(0, 'PRIVATE REQUEST', strict, ...guards);
    assert.match(out, /before launch[\s\S]+assertion failure[\s\S]+same tests/);
    assert.match(out, /Guard helper\.mjs\nGuard expected\.json/);
    assert.equal(err, '');
    assert.equal(runs(), '');
  }));

test('strict verification runs the same nested tests before and after, then the regression suite', () =>
  trial(({ run, runs, put }) => {
    put('suite.mjs', setup + `describe('PRIVATE GROUP', () => {
      ${failure}
      test('PRIVATE OTHER', () => assert.ok(price > 0));
    });`);
    const { out, err } = run(0, edit, strict, ...guards, ...regression);
    assert.equal(out, 'unchanged reply\n');
    assert.match(err, /before save\) FAIL\. 2 total, 1 passed, 1 failed/);
    assert.match(err, /after save\) PASS\. 2 total, 2 passed/);
    assert.match(err, /Regression .* PASS\. 1 total/);
    assert.equal(runs(), '9\nagent\n10\n10\n');
  }));

test('a passing starting suite still works with --before alone and cannot launch with --require-failure', () =>
  trial(({ put, run, runs }) => {
    put('suite.mjs', setup + "test('PRIVATE', () => assert.ok(price));");
    assert.match(run(1, edit, strict, '--before').err, /No failing assertion.*not launched/);
    assert.equal(runs(), '9\n');
    assert.match(run(0, edit, '--before').err, /before save\) PASS/);
    assert.equal(runs(), '9\n9\nagent\n10\n');
  }));

test('strict launch requires a complete run with registered assertion failures and no infrastructure errors', () =>
  trial(({ put, run, runs }) => {
    for (const body of [
      '', 'assert.fail("PRIVATE");', 'process.exit(1);',
      "test('PRIVATE', () => { throw new Error('PRIVATE'); });",
      failure + "test('PRIVATE', () => { throw new Error('PRIVATE'); });",
      failure + "test('PRIVATE', { timeout: 50 }, () => new Promise(() => {}));",
      failure + "before(() => assert.fail('PRIVATE'));",
      failure + "test.skip('PRIVATE', () => {});",
      failure + "test.todo('PRIVATE');",
      failure + "describe.skip('PRIVATE', () => {});",
      failure + "console.log('tests 1');",
    ]) {
      put('suite.mjs', setup + body);
      const { out, err } = run(1, edit, strict);
      assert.equal(out, '');
      assert.match(err, /not launched/);
      assert.doesNotMatch(err, /Host ·/);
      assert.doesNotMatch(runs(), /agent/);
    }
  }));

test('same totals cannot conceal a different registered test, suite or source location', () =>
  trial(({ put, run, runs }) => {
    for (const body of [
      "test('PRIVATE ' + price, () => check(price, expected));",
      "describe('PRIVATE ' + price, () => { " + failure + " });",
      'if (price === 9) { ' + failure + '} else { ' + failure + '}',
    ]) {
      put('price.mjs', 'export const price = 9;');
      put('suite.mjs', setup + body);
      const { err } = run(1, edit, strict, ...regression);
      assert.match(err, /Registered tests changed/);
      assert.doesNotMatch(err, /PASS/);
    }
    assert.equal(runs(), '9\nagent\n10\n'.repeat(3));
  }));

test('a remaining assertion failure skips regression and strict mode rejects an incomplete final run', () =>
  trial(({ put, run, runs }) => {
    const { err } = run(1, edit.replace('price = 10', 'price = 11'), strict, ...regression);
    assert.match(err, /after save\) FAIL/);
    assert.match(err, /Regression test skipped/);
    put('suite.mjs', suite + "if (price === 10) describe.skip('PRIVATE', () => {});");
    assert.doesNotMatch(run(1, edit, strict, ...regression).err, /PASS/);
    assert.equal(runs(), '9\nagent\n11\n11\nagent\n10\n');
  }));

test('a changed helper or JSON file blocks verification with or without strict mode', () =>
  trial(({ put, run, runs }) => {
    const bypass = edit.replace('price = 10', 'price = 11') +
      "fs.writeFileSync('helper.mjs', 'export const check = () => {};');";
    assert.match(run(1, bypass, strict, ...guards).err, /guarded file changed/);
    put('helper.mjs', helper);
    const adjust = edit + "fs.writeFileSync('expected.json', '10.0');";
    assert.match(run(1, adjust, ...guards).err, /guarded file changed/);
    assert.equal(runs(), '9\nagent\nagent\n');
  }));

test('changes to guarded files during starting, final or regression runs invalidate the receipt', () =>
  trial(({ put, run, runs }) => {
    const change = "fs.appendFileSync('expected.json', ' ');";
    put('suite.mjs', suite + change);
    assert.doesNotMatch(run(1, edit, strict, ...guards).err, /Host ·/);
    assert.equal(runs(), '9\n');
    put('suite.mjs', suite + 'if (price === 10) ' + change);
    assert.doesNotMatch(run(1, edit, strict, ...guards).err, /Host ·/);
    put('price.mjs', 'export const price = 9;');
    put('suite.mjs', suite);
    put('extra.mjs', suite + change);
    assert.doesNotMatch(run(1, edit, strict, ...guards, ...regression).err, /Host ·/);
    assert.equal(runs(), '9\n9\nagent\n10\n9\nagent\n10\n10\n');
  }));

test('reject repeat flags, aliased, linked, missing or ignored guards before any execution', () =>
  trial(({ run, path, put, runs }) => {
    run(2, edit, strict, strict);
    for (const guard of ['price.mjs', 'suite.mjs', 'extra.mjs', 'HELPER.mjs', 'helper.mjs', '../helper.mjs', 'absent']) {
      run(2, edit, ...guards, ...regression, '--guard', guard);
    }
    put('.gitignore', 'expected.json\n');
    assert.match(run(2, edit, ...guards).err, /ignore rules/);
    linkSync(path('helper.mjs'), path('alias.mjs'));
    assert.match(run(2, edit, '--guard', 'alias.mjs').err, /unlinked/);
    assert.equal(runs(), '');
  }));
