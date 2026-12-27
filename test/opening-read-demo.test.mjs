import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { screenScript } from '../scripts/export-opening-read.mjs';

const read = async path => (await readFile(new URL('../' + path, import.meta.url), 'utf8')).replaceAll('\r\n', '\n');
const page = 'docs/opening-read/';

test('offline demo reproduces all 42 frozen choices using only public requests and file metadata', async () => {
  const script = await read(page + 'screen.js');
  assert.equal(script, await screenScript());
  const window = {};
  runInNewContext(script, { window });
  const { examples, openingRead } = window.apeOpening;
  assert.equal(examples.length, 42);
  const matrix = {};
  let matches = 0;
  let controls = 0;
  for (const item of examples) {
    assert.deepEqual(Object.keys(item).sort(), ['approved', 'id', 'language', 'request', 'selected', 'target', 'workload']);
    const files = item.approved;
    for (const file of files) {
      assert.deepEqual(Object.keys(file).sort(), ['bytes', 'path', 'whole']);
      assert.ok(Number.isSafeInteger(file.bytes) && file.bytes > 0);
    }
    const host = { approved: true, files };
    const actual = openingRead(item.request, host)?.path ?? null;
    assert.equal(actual, item.selected, item.id);
    assert.equal(openingRead(item.request, { approved: false, files }), null);
    assert.equal(openingRead(null, host), null);
    if (actual) assert.equal(actual, item.target);
    if (actual === item.target) matches++;
    if (item.workload === 'control') {
      assert.equal(actual, null);
      controls++;
      continue;
    }
    const row = matrix[item.workload] ??= {};
    assert.ok(!Object.hasOwn(row, item.language));
    row[item.language] = actual ? 'Read' : item.target ? 'Miss' : 'Inline';
  }
  assert.equal(matches, 37);
  assert.equal(controls, 30);
  assert.deepEqual(matrix, {
    code: { en: 'Miss', es: 'Read', fr: 'Read' },
    extraction: { en: 'Inline', es: 'Read', fr: 'Miss' },
    classification: { en: 'Miss', es: 'Read', fr: 'Inline' },
    writing: { en: 'Miss', es: 'Inline', fr: 'Miss' },
  });
});

test('public preview is discoverable and keeps edits in this tab', async () => {
  const url = 'https://dattadhebe.github.io/ape/opening-read/';
  for (const file of ['README.md', 'docs/index.html', 'docs/llms.txt', 'docs/sitemap.xml']) {
    assert.ok((await read(file)).includes(url), file);
  }
  const html = await read(page + 'index.html');
  assert.match(html, /connect-src 'none'/);
  assert.match(html, /script-src 'self'/);
  assert.doesNotMatch(html, /<script[^>]*src="(?:https?:|\/\/)/);
  for (const n of ['4 of 9', '3 of 3', '30 of 30']) assert.ok(html.includes(n));
  const app = await read(page + 'app.js');
  assert.doesNotMatch(app, /\b(?:fetch|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|innerHTML)\b/);
});
