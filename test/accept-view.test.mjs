import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = name => readFileSync(new URL('../docs/accept/' + name, import.meta.url), 'utf8');
const page = source('index.html');
const view = source('view.js');
const engine = source('engine.js') + '\n' + source('one-object.js');

function open() {
  const nodes = new Map([...page.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => [id, {
    dataset: {},
    setAttribute(name, value) { this[name] = value; },
    addEventListener(event, callback) { this[event] = callback; },
  }]));
  const el = id => nodes.get(id);
  el('mode').value = page.match(/<select id="mode">\s*<option value="([^"]+)"/)[1];
  el('spec').value = page.match(/<input id="spec"[^>]*value="([^"]*)"/)[1];
  el('reply').value = page.match(/<textarea id="reply"[^>]*>([\s\S]*?)<\/textarea>/)[1];
  runInNewContext(engine + '\n' + view, {
    TextEncoder, window: {}, document: { getElementById: el },
  });
  return el;
}

test('one-object mode is explicit, supports nested multilingual replies and retains the field list', () => {
  const el = open();
  assert.equal(el('mode').value, 'fields');
  assert.match(page, /ape accept --object/);
  el('spec').value = 'id:integer';
  el('nested').click();
  assert.equal(el('mode').value, 'object');
  assert.equal(el('field-list').hidden, true);
  assert.equal(el('object-info').hidden, false);
  assert.equal(el('nested')['aria-pressed'], 'true');
  const nested = el('output').textContent;
  assert.deepEqual(JSON.parse(nested), { pedido: { 商品: '梨', quantité: 8 }, destinos: ['Lima', '東京'] });
  el('mode').value = 'fields';
  el('mode').change();
  assert.equal(el('spec').value, 'id:integer');
  assert.equal(el('field-list').hidden, false);
  assert.equal(el('output').textContent, '');
  el('mode').value = 'object';
  el('mode').change();
  el('reply').value = nested;
  el('reply').input();
  assert.equal(el('output').textContent, nested);
  assert.match(el('reason').textContent, /fields and facts/);
  el('reply').value = '{"x":{"a":1,"a":2}}';
  el('reply').input();
  assert.equal(el('output').textContent, '');
  assert.match(el('reason').textContent, /duplicate keys/);
  el('wrong-type').click();
  assert.equal(el('mode').value, 'fields');
  assert.equal(el('result').dataset.state, 'declined');
});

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

test('the ticket examples show fence recovery, two declines and an allowed but incorrect label', () => {
  const el = open();
  el('fenced-ticket').click();
  assert.equal(el('fenced')['aria-pressed'], 'false');
  assert.equal(el('fenced-ticket')['aria-pressed'], 'true');
  assert.equal(el('spec').value, 'start:time,queue:enum/billing/login/other');
  assert.ok(page.includes('npx --ignore-scripts DattaDhebe/ape accept --json "' + el('spec').value + '"'));
  assert.match(el('decision').textContent, /fence removed/);
  assert.equal(el('output').textContent, '{"start":"09:15","queue":"billing"}');
  el('invalid-time').click();
  assert.match(el('reason').textContent, /24:15/);
  assert.equal(el('result').dataset.state, 'declined');
  assert.equal(el('output').textContent, '');
  assert.equal(el('output').hidden, true);
  assert.equal(el('empty').hidden, false);
  el('wrong-queue').click();
  assert.match(el('decision').textContent, /wrong queue/);
  assert.equal(el('output').textContent, '{"start":"09:15","queue":"login"}');
  assert.equal(el('output').hidden, false);
  el('unknown-label').click();
  assert.match(el('reason').textContent, /sales/);
  assert.equal(el('result').dataset.state, 'declined');
  assert.equal(el('output').textContent, '');
  el('plain').click();
  assert.equal(el('unknown-label')['aria-pressed'], 'false');
  assert.equal(el('spec').value, 'name:string,count:integer');
  assert.equal(el('output').textContent, '{"name":"pears","count":8}');
});

test('manual time, label and field edits revalidate without retaining an earlier accepted reply', () => {
  const el = open();
  el('fenced-ticket').click();
  const good = '{"start":"23:59", "queue":"other"}';
  for (const invalid of ['{"start":"9:15","queue":"billing"}', '{"start":"00:00","queue":"Billing"}']) {
    el('reply').value = good;
    el('reply').input();
    assert.equal(el('output').textContent, good);
    assert.equal(el('fenced-ticket')['aria-pressed'], 'false');
    el('reply').value = invalid;
    el('reply').input();
    assert.equal(el('spec')['aria-invalid'], 'false');
    assert.equal(el('output').textContent, '');
    assert.equal(el('result').dataset.state, 'declined');
  }
  el('fenced-ticket').click();
  el('spec').value = 'start:time,queue:enum/billing/billing';
  el('spec').input();
  assert.equal(el('fenced-ticket')['aria-pressed'], 'false');
  assert.equal(el('spec')['aria-invalid'], 'true');
  assert.equal(el('output').textContent, '');
  el('spec').value = 'start:time,queue:enum/billing/support-team';
  el('spec').input();
  assert.equal(el('spec')['aria-invalid'], 'false');
  assert.equal(el('output').textContent, '{"start":"09:15","queue":"billing"}');
});
