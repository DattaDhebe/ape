import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { literalCheck } from '../profiles/accept-literal.mjs';
import { literalEngine } from '../scripts/export-literal.mjs';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const controls = JSON.parse(read('eval/agent/labels/controls.json'));
const browser = {};
const source = read('docs/accept/literal-engine.js');
runInNewContext(source, { window: browser, TextEncoder });

test('terminal and offline page use identical label and ID rules', () => {
  assert.equal(source, literalEngine());
  assert.equal(new Set(controls.map(c => c.id)).size, 42);
  assert.equal(controls.filter(c => c.expected !== null).length, 12);
  assert.ok(JSON.parse(read('package.json')).files.includes('profiles/accept-literal.mjs'));
  for (const check of [literalCheck, browser.apeLiteralCheck]) {
    for (const { id, spec, reply, expected } of controls) {
      const actual = check('--label', spec)(reply);
      assert.equal(actual.accepted, expected !== null, id);
      assert.equal(actual.text ?? null, expected, id);
    }
    const lookup = check('--id', 'PK-/4/NONE');
    assert.equal(lookup('\x60PK-0088\x60').text, 'PK-0088');
    assert.equal(lookup('**NONE**').text, 'NONE');
    for (const invalid of ['pk-0048', 'PK-12', 'PK-0088 or NONE', 'PK-٠٠٨٨', 'PK-00088', '"NONE"', '\uFEFFNONE']) {
      assert.equal(lookup(invalid).accepted, false);
    }
    const words = check('--label', 'दोष/ठीक/جيد/確認/é');
    for (const word of ['दोष', 'ठीक', 'جيد', '確認', 'é']) assert.equal(words('**' + word + '**').text, word);
    assert.equal(words('e\u0301').accepted, false);
    assert.equal(words('é' + ' '.repeat(65534)).text, 'é');
    assert.equal(words('é' + ' '.repeat(65535)).accepted, false);
    assert.equal(words(null).accepted, false);
    for (const spec of [null, 'one', 'one/one', 'one//two', 'ok/a\uFE0F', 'ok/a\u200D', 'ok/../', 'a/'.repeat(32) + 'b',
      'x/' + 'a'.repeat(65), Array.from({ length: 24 }, (_, i) => 'x'.repeat(52) + i).join('/')]) {
      assert.equal(check('--label', spec), null);
    }
    for (const spec of ['pk-/4/NONE', 'PK-/04/NONE', 'PK-/17/NONE', 'PK-/4/-', 'PK-/4/NONE/NEW', 'X/3/NONE']) {
      assert.equal(check('--id', spec), null);
    }
  }
});

test('CLI emits only the single accepted value and keeps rejects and usage errors private', () => {
  const cli = fileURLToPath(new URL('../ape-entry.mjs', import.meta.url));
  function run(flag, spec, input, code, expected = '') {
    const r = spawnSync(process.execPath, [cli, 'accept', flag, spec], { input, windowsHide: true });
    assert.ifError(r.error);
    assert.equal(r.status, code);
    assert.equal(r.stdout.toString(), expected);
    assert.doesNotMatch(r.stderr.toString(), /privateValue|secretSpec/);
    if (!code) assert.equal(r.stderr.length, 0);
  }
  run('--label', 'urgent/normal', '\x60\x60\x60text\r\nurgent\r\n\x60\x60\x60\r\n', 0, 'urgent');
  run('--id', 'PK-/4/NONE', 'PK-0014\n', 0, 'PK-0014');
  run('--label', 'urgent/normal', 'normal, privateValue', 1);
  run('--label', 'urgent/normal', Buffer.from([0xff]), 1);
  run('--label', 'secretSpec', 'privateValue', 2);
  run('--id', 'PK-/0/NONE', 'privateValue', 2);
});
