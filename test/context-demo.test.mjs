import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { contextualPrompt } from '../profiles/contextual.mjs';
import { approved, demoScript } from '../scripts/export-context-demo.mjs';

const read = async name => (await readFile(new URL('../docs/contextual/' + name, import.meta.url), 'utf8'))
  .replaceAll('\r\n', '\n');
const [html, script] = await Promise.all(['index.html', 'demo.js'].map(read));

function openDemo() {
  const element = () => ({
    children: [], append(...nodes) { this.children.push(...nodes); },
    addEventListener(key, fn) { this[key] = fn; },
    setAttribute(key, value) { this[key] = value; },
  });
  const ui = Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(([, id]) => [id, element()]));
  runInNewContext(script, { TextEncoder, document: { getElementById: id => ui[id], createElement: element } });
  return ui;
}

function verifyPreview(ui) {
  const request = ui.demoRequest.value;
  const result = contextualPrompt(request, approved);
  assert.equal(ui.demoOriginal.textContent, request);
  assert.equal(ui.demoPrefix.textContent + ui.demoOriginal.textContent, result.request);
  assert.equal(ui.demoBytes.textContent, '+' + Buffer.byteLength(ui.demoPrefix.textContent) + ' bytes');
  assert.equal(ui.demoMatch.textContent, result.source
    ? 'Matched ' + result.source + ' by ' + result.via + '.' : 'No reference added.');
  return result.via;
}

test('offline contextual demo is generated from the selector and only uses fixed examples', async () => {
  assert.equal(script, await demoScript());
  assert.match(html, /<script src="demo\.js" defer><\/script>/);
  assert.match(html, /connect-src 'none'/);
  assert.doesNotMatch(script, /innerHTML|localStorage|fetch\(|XMLHttpRequest|FileReader/);
  const ui = openDemo();
  assert.equal(ui.demoPanel.hidden, false);
  assert.equal(ui.demoFallback.hidden, true);
  assert.deepEqual(ui.demoFiles.children.map(node => node.textContent),
    Object.entries(approved).flatMap(([path, text]) => [text.split('\n')[0], path]));
  assert.equal(verifyPreview(ui), 'path');
});

test('the five examples show both matches, both declines and the known future-task error', () => {
  const ui = openDemo();
  const buttons = ui.buttons.children;
  assert.deepEqual(buttons.map(button => {
    button.click();
    assert.deepEqual(buttons.filter(node => node['aria-pressed'] === 'true'), [button]);
    return verifyPreview(ui);
  }), ['path', 'title', undefined, undefined, 'title']);
  assert.match(ui.demoReason.textContent, /False positive/);
  assert.equal(ui.demoDecision.className, 'loss');
});

test('edits preserve the exact original and track Node across quotes, ambiguity and unsupported input', () => {
  const ui = openDemo();
  ui.buttons.children.at(-1).click();
  for (const request of [
    'Using “class fees”, how much does pottery cost?', 'Summarize club/fees.txt.',
    '  From Studio Schedule, return the start time.  ', 'What starts at 10?',
    'From club/fees.txt, return the price from Class Fees.', 'From ../club/fees.txt, return the price.',
    'From club/studio.txt, what time?\nDo not open it.', 'From Class Fees, return a price.' + ' '.repeat(2048),
    '</span><img src=x>', 'Café', '',
  ]) {
    ui.demoRequest.value = request;
    ui.demoRequest.input();
    verifyPreview(ui);
    assert.equal(ui.demoReason.textContent, '');
    assert.equal(ui.demoDecision.className, '');
    assert.ok(ui.buttons.children.every(button => button['aria-pressed'] === 'false'));
  }
});
