import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = name => readFileSync(new URL('../docs/accept/' + name, import.meta.url), 'utf8');
const page = source('index.html');
const view = source('view.js');
const engine = source('engine.js');

function open() {
  const nodes = new Map([...page.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => [id, {
    dataset: {},
    setAttribute(name, value) { this[name] = value; },
    addEventListener(event, callback) { this[event] = callback; },
  }]));
  const el = id => nodes.get(id);
  el('spec').value = page.match(/<input id="spec"[^>]*value="([^"]*)"/)[1];
  el('reply').value = page.match(/<textarea id="reply"[^>]*>([\s\S]*?)<\/textarea>/)[1];
  runInNewContext(engine + '\n' + view, {
    TextEncoder, window: {}, document: { getElementById: el },
  });
  return el;
}

test('the local check shows the exact object, fallback and a wrong value that passes', () => {
  const el = open();
  assert.equal(el('fenced')['aria-pressed'], 'true');
  assert.match(el('decision').textContent, /fence removed/);
  assert.equal(el('output').textContent, '{"name":"pears","count":8}');
  el('wrong-type').click();
  assert.equal(el('result').dataset.state, 'declined');
  assert.equal(el('output').textContent, '');
  assert.equal(el('output').hidden, true);
  el('wrong-count').click();
  assert.equal(el('output').hidden, false);
  assert.match(el('decision').textContent, /count is wrong/);
  assert.equal(el('output').textContent, '{"name":"pears","count":18}');
  el('plain').click();
  assert.equal(el('output').textContent, el('reply').value);
  assert.match(el('decision').textContent, /unchanged/);
});

test('edits are checked locally, preserve text and clear stale output on errors', () => {
  assert.match(page, /connect-src 'none'/);
  assert.doesNotMatch(view, /innerHTML|localStorage|sessionStorage|fetch\(/);
  const el = open();
  el('spec').value = 'text:string';
  el('spec').input();
  assert.equal(el('fenced')['aria-pressed'], 'false');
  assert.equal(el('output').textContent, '');
  el('reply').value = '{"text": "<img src=example>"}';
  el('reply').input();
  assert.equal(el('output').textContent, el('reply').value);
  el('reply').value = JSON.stringify({ text: 'é'.repeat(32768) });
  el('reply').input();
  assert.match(el('decision').textContent, /too large/);
  assert.equal(el('output').textContent, '');
  el('fenced').click();
  el('spec').value = 'count:bool';
  el('spec').input();
  assert.equal(el('spec')['aria-invalid'], 'true');
  assert.equal(el('output').textContent, '');
});
