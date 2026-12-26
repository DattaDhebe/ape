import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { link, mkdir, readdir, realpath, rename, symlink, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { approveFields } from '../profiles/field-source.mjs';
import { withProject } from '../scripts/check-setup.mjs';

const json = '{\r\n  "name": "Étoile", "version": "1.2.0", "private": true\r\n}\r\n';
const nested = 'data/stores.json';
const linkType = process.platform === 'win32' ? 'junction' : 'dir';

function trial(run) {
  return withProject(async ({ cwd, root, options }) => {
    const base = await realpath(cwd);
    const path = name => join(base, name);
    const put = (name, text = json) => writeFile(path(name), text);
    await mkdir(path('data'));
    await put('package.json');
    await put(nested, '[{"id":"001","name":"Elbe"}]');
    const approve = (...names) => approveFields(base, names);
    await run({ base, root, options, path, put, approve });
  });
}

test('project approval binds the selected JSON files and preserves their original bytes', () =>
  trial(async ({ base, path, put }) => {
    const files = ['package.json', nested];
    await put('unselected.json');
    const before = await readdir(base, { recursive: true });
    const pending = approveFields(base, files);
    files[0] = 'unselected.json';
    const get = await pending;
    assert.equal(await get('package.json'), json);
    assert.equal(await get(nested), '[{"id":"001","name":"Elbe"}]');
    for (const name of ['unselected.json', 'data\\stores.json', './package.json', path(nested), 'PACKAGE.JSON',
      null, {}, ['package.json'], Symbol()]) assert.equal(await get(name), null);
    assert.deepEqual(await readdir(base, { recursive: true }), before);
  }));

test('invalid inventories, mixed file types, hidden files and non-project roots disable approval', () =>
  trial(async ({ base, root, path, approve, put }) => {
    let called = false;
    const getter = Object.defineProperty([], 0, { get() { called = true; return 'package.json'; } });
    for (const files of [null, [], getter, new Proxy(['package.json'], {}), ['package.json', 'package.json'],
      ['package.json', 'text.txt'], ['package.json', 'secret.json'], ['package.json', 'missing.json'],
      ['.hidden.json'], ['../x.json'], ['settings.json'], ['/x.json'], [nested, 'data//other.json']]) {
      assert.equal(await approveFields(base, files), null);
    }
    assert.equal(called, false);
    const eight = Array.from({ length: 8 }, (_, i) => 'a' + i + '.json');
    for (const item of eight) await put(item);
    assert.equal(typeof await approve(...eight), 'function');
    assert.equal(await approve(...eight, nested), null);
    for (const dir of [root, '.', base + '/../project', path('data'), path('package.json'), null]) {
      assert.equal(await approveFields(dir, ['package.json']), null);
    }
    await mkdir(path('data/.git'));
    assert.equal(await approve(nested), null);
  }));

test('exact byte and identity checks reject changes, equal-size edits, replacements and deletion', () =>
  trial(async ({ approve, put, path }) => {
    const get = await approve(nested, 'package.json');
    await put('package.json', json.replace('1.2.0', '1.2.1'));
    assert.equal(await get('package.json'), null);
    assert.ok((await get(nested))?.includes('Elbe'));
    const replacement = await approve('package.json');
    await rename(path('package.json'), path('old.json'));
    await put('package.json', json.replace('1.2.0', '1.2.1'));
    assert.equal(await replacement('package.json'), null);
    await unlink(path(nested));
    assert.equal(await get(nested), null);
  }));

test('Git ignore changes revoke a selected file even when the index tracks it', () =>
  trial(async ({ approve, put, options, path }) => {
    execFileSync('git', ['add', '--', nested], options);
    const get = await approve(nested);
    assert.ok(await get(nested));
    await put('data/.gitignore', 'stores.json\n');
    assert.equal(await get(nested), null);
    assert.equal(await approve(nested), null);
    assert.equal(await approve(nested, 'package.json'), null);
    await put('data/.gitignore', '');
    await mkdir(path('.git/info'), { recursive: true });
    await put('.git/info/exclude', 'data/\n');
    assert.equal(await get(nested), null);
  }));

test('a missing or redirected Git directory invalidates the reader', () =>
  trial(async ({ approve, path, put }) => {
    const get = await approve('package.json');
    assert.equal(await get('package.json'), json);
    await rename(path('.git'), path('repository'));
    assert.equal(await get('package.json'), null);
    await put('.git', 'gitdir: repository\n');
    assert.equal(await approve('package.json'), null);
    await unlink(path('.git'));
    await symlink(path('repository'), path('.git'), linkType);
    assert.equal(await get('package.json'), null);
  }));

test('reject links, nested checkouts and ambiguous capitalization before and after approval', () =>
  trial(async ({ approve, put, root, path }) => {
    const get = await approve(nested);
    await link(path(nested), path('alias.json'));
    assert.equal(await get(nested), null);
    assert.equal(await approve(nested), null);
    await unlink(path('alias.json'));
    await symlink(path('data'), path('linked'), linkType);
    assert.equal(await approve('linked/stores.json'), null);
    const alias = join(root, 'linked-root');
    await symlink(path(''), alias, linkType);
    assert.equal(await approveFields(alias, [nested]), null);
    await put('Caps.json');
    assert.equal(await approve('caps.json'), null);
    if (process.platform === 'linux') {
      await put('caps.json');
      assert.equal(await approve('caps.json'), null);
      await symlink(path(nested), path('copy.json'));
      assert.equal(await approve('copy.json'), null);
    }
    const reread = await approve(nested);
    await rename(path('data'), path('moved'));
    await symlink(path('moved'), path('data'), linkType);
    assert.equal(await reread(nested), null);
  }));

test('support exactly 64 KiB of UTF-8 including whitespace and reject overflow or invalid JSON', () =>
  trial(async ({ approve, put }) => {
    const large = '{"name":"' + 'é'.repeat(32762) + '"}\n';
    assert.equal(Buffer.byteLength(large), 65536);
    await put(nested, large);
    const get = await approve(nested);
    assert.equal(await get(nested), large);
    for (const bad of [large + '\n', 'null', '', ' ', 'not JSON', '"string"', '1', '\ufeff{}',
      Buffer.from([0x5b, 0x22, 0xc3, 0x28, 0x22, 0x5d])]) {
      await put(nested, bad);
      assert.equal(await approve(nested), null);
    }
  }));

test('screen all decoded keys and values including escapes, duplicates and hidden controls', () =>
  trial(async ({ approve, put }) => {
    const sample = 'a'.repeat(26);
    const cases = ['{"p\\u0061ssword":"x"}', '{"details":[{"clientSecret":"x"}]}',
      '{"note":"\\u0000"}', '{"k\\u202e":"x"}', '["\\ud800"]', '["\\ufeff"]',
      '{"note":"B\\u0065arer ' + sample + '","note":"y"}',
      '{"link":"https:\\/\\/person:sample@example.invalid"}', '{"endpoint":"api_key\\u003dx"}',
      '{"note":"sk-' + sample + '"}', '{"note":"password: x"}', '{"note":"-----BEGIN PRIVATE KEY-----"}'];
    for (const text of cases) {
      await put(nested, text);
      assert.equal(await approve(nested), null);
    }
    await put(nested, '{"description":"a \\"quoted\\" sentence", "script":"test:unit"}');
    assert.equal(typeof await approve(nested), 'function');
  }));
