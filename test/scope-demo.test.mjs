import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { folderGuide } from '../profiles/folder-guide.mjs';
import { scopeData } from '../scripts/export-scope.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const handbook = read('eval/agent/scoped/handbook.md');
const rule = read('profiles/coding.md').trim();
const html = read('docs/scope/index.html');
const data = read('docs/scope/data.js');
const app = read('docs/scope/app.js');

test('offline scope preview uses the current public guides and a reversible setup example', () => {
  assert.equal(data, scopeData());
  assert.match(html, /connect-src 'none'/);
  assert.deepEqual(Array.from(html.matchAll(/<script src="(.*?)" defer>/g), m => m[1]), ['data.js', 'app.js']);
  assert.ok(html.includes('https://github.com/DattaDhebe/ape/tree/main/eval/agent/scoped'));
  assert.match(html, /UTF-8 file sizes/);
  assert.match(html, /--check/);
  assert.match(html, /scope --undo/);
  assert.match(html, /Later edits block automatic undo/);
  const marker = html.match(/id="marker">([^<]+)<\/pre>/)[1];
  assert.equal(folderGuide(marker, 'AGENTS.md', rule).sections[0].path, 'packages/shop');
});

function demo() {
  const element = () => ({
    children: [],
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
    addEventListener(name, listener) { this[name] = listener; },
  });
  const ui = Object.fromEntries(Array.from(html.matchAll(/ id="([^"]+)"/g), m => [m[1], element()]));
  ui.client.value = 'codex';
  const document = { getElementById: id => ui[id], createElement: element };
  runInNewContext(data + '\n' + app, { document, TextEncoder });
  return ui;
}

test('both clients show the exact root, matching local guide and combined UTF-8 bytes in all six locations', () => {
  const ui = demo();
  assert.equal(ui.demo.hidden, false);
  assert.equal(ui.fallback.hidden, true);
  assert.equal(ui.folder.value, 'packages/shop');
  for (const [client, file] of [['codex', 'AGENTS.md'], ['claude', 'CLAUDE.md']]) {
    ui.client.value = client;
    ui.client.change();
    const { root, sections } = folderGuide(handbook, file, rule);
    assert.equal(ui['root-text'].textContent, root);
    assert.equal(ui['root-file'].textContent, file);
    assert.equal(ui.guide.textContent, file);
    assert.equal(ui.preview.textContent, 'npx --ignore-scripts DattaDhebe/ape scope --agent ' + client);
    assert.deepEqual(ui.folder.children.map(o => o.value), sections.map(s => s.path));
    for (const local of [...sections, null]) {
      ui.folder.value = local?.path ?? '';
      ui.folder.change();
      const bytes = Buffer.byteLength(root + (local?.text ?? ''));
      assert.equal(ui.full.value, Buffer.byteLength(handbook));
      assert.equal(ui.scoped.value, bytes);
      assert.equal(ui.before.textContent, Buffer.byteLength(handbook).toLocaleString('en-US') + ' bytes');
      assert.equal(ui.after.textContent, bytes.toLocaleString('en-US') + ' bytes');
      assert.equal(ui.local.hidden, !local);
      assert.equal(ui['local-text'].textContent, local?.text ?? '');
      assert.equal(ui['local-file'].textContent, local ? local.path + '/' + file : '');
      assert.ok(sections.some(s => s !== local && ui.other.textContent === s.path + '/' + file));
      assert.deepEqual(ui.files.children.map(li => li.children.map(node => node.textContent)), [
        [file, 'Auto-loads'],
        ...sections.map(s => [s.path + '/' + file, s === local ? 'Auto-loads' : 'Lookup only']),
      ]);
    }
  }
});
