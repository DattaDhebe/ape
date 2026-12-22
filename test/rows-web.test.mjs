import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { browserEngine } from '../scripts/export-rows.mjs';
import { compactRows } from '../rows.mjs';

const read = async name => (await readFile(new URL('../docs/rows/' + name, import.meta.url), 'utf8')).replaceAll('\r\n', '\n');
const engine = await read('engine.js');
const view = await read('view.js');
const markup = await read('index.html');

function preview() {
  const nodes = Object.fromEntries([...markup.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => [
    id, { value: '', dataset: {}, setAttribute(k, v) { this[k] = v; }, focus() {} },
  ]));
  const document = { getElementById(id) { assert.ok(nodes[id], id); return nodes[id]; } };
  runInNewContext(engine + '\n' + view, { document, TextEncoder, TextDecoder });
  return nodes;
}

test('the offline demo uses the frozen codec, disables remote connections and never renders HTML from data', async () => {
  assert.equal(engine, await browserEngine());
  assert.match(markup, /connect-src 'none'/);
  assert.doesNotMatch(markup, /<script[^>]* src="https?:|<form/);
  assert.doesNotMatch(view, /innerHTML|localStorage|sessionStorage|fetch\(|XMLHttpRequest/);
  const p = preview();
  const original = p.source.value;
  assert.equal(p.output.textContent, compactRows(original));
  assert.equal(p.download.disabled, false);
  p.mode.onclick();
  assert.equal(p.output.textContent, original);
  p.nested.onclick();
  assert.equal(p.output.textContent, '');
  assert.equal(p.download.disabled, true);
  p.dense.onclick();
  assert.equal(p.source.value, JSON.stringify(JSON.parse(original)));
  p.source.value = '<script>text';
  p.source.oninput();
  assert.equal(p.copy.disabled, true);
  assert.equal(p.output.textContent, '');
});

test('the most recent input wins, including invalid data and file bytes with CRLF', async () => {
  const p = preview();
  let finish;
  const open = fn => p.file.onchange({ target: { files: [{ size: 1024, arrayBuffer: fn }] } });
  const original = p.source.value.replaceAll('\n', '\r\n') + '\r\n';
  const bytes = new TextEncoder().encode(original);
  const pending = open(() => new Promise(resolve => { finish = resolve; }));
  p.clear.onclick();
  finish(bytes);
  await pending;
  assert.equal(p.output.textContent, '');
  await open(() => bytes);
  p.mode.onclick();
  assert.equal(p.output.textContent, original);
  await open(() => Uint8Array.of(0xff));
  assert.equal(p.output.textContent, '');
  assert.equal(p.download.disabled, true);
});
