import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const read = file => readFileSync(new URL('../docs/accept/' + file, import.meta.url), 'utf8');
const page = read('labels.html');
const view = read('labels.js');
const engine = read('literal-engine.js');

function open(script = engine) {
  const nodes = new Map();
  for (const [, id] of page.matchAll(/\bid="([^"]+)"/g)) {
    assert.ok(!nodes.has(id), id);
    nodes.set(id, {
      dataset: {},
      setAttribute(name, value) { this[name] = value; },
      addEventListener(event, callback) { this[event] = callback; },
      type(value) { this.value = value; this.input(); },
    });
  }
  const el = id => nodes.get(id);
  for (const [, id, value] of page.matchAll(/<input id="([^"]+)"[^>]*value="([^"]*)"/g)) el(id).value = value;
  el('mode').value = page.match(/<select id="mode">\s*<option value="([^"]+)"/)[1];
  el('reply').value = page.match(/<textarea id="reply"[^>]*>([\s\S]*?)<\/textarea>/)[1];
  runInNewContext(script + '\n' + view, { window: {}, TextEncoder, document: { getElementById: el } });
  return el;
}

test('the local widget loads the validator first and leaves the static fallback if it is missing', () => {
  assert.match(page, /connect-src 'none'/);
  assert.match(page, /src="literal-engine\.js" defer><\/script>\s*<script src="labels\.js" defer>/);
  assert.doesNotMatch(view, /innerHTML|localStorage|sessionStorage|fetch\(|location\.|document\.cookie/);
  assert.ok(page.includes('href="../languages/ceiling.html"'));
  assert.ok(page.includes('href="./"'));
  assert.equal(open('')('reply').input, undefined);
});

test('an allowed wrong answer still reaches the program and the source comparison is independent', () => {
  const el = open();
  assert.equal(el('wrapped')['aria-pressed'], 'true');
  assert.match(el('reason').textContent, /backticks/);
  assert.equal(el('output').textContent, 'infra');
  assert.equal(el('comparison').textContent, 'Matches source');
  const command = 'npx --ignore-scripts DattaDhebe/ape accept --label "code/infra/review"';
  assert.equal(el('command').textContent, command);
  el('wrong-label').click();
  assert.equal(el('wrapped')['aria-pressed'], 'false');
  assert.equal(el('result').dataset.state, 'accepted');
  assert.equal(el('output').textContent, 'code');
  assert.equal(el('comparison').textContent, 'Differs from source');
  el('source').type('code');
  assert.equal(el('comparison').textContent, 'Matches source');
  el('source').type('');
  assert.equal(el('comparison').textContent, '');
  assert.equal(el('wrong-label')['aria-pressed'], 'false');
  assert.equal(el('output').textContent, 'code');
  assert.equal(el('command').textContent, command);
});

test('Unicode labels retain exact spelling and extra text clears the previous answer', () => {
  const el = open();
  el('hindi').click();
  assert.equal(el('output').textContent, 'हाँ');
  assert.match(el('reason').textContent, /bold/);
  assert.match(el('command').textContent, /--label "हाँ\/नहीं"$/);
  el('labels').type('café/茶');
  el('reply').type(' \t茶\n');
  assert.equal(el('output').textContent, '茶');
  for (const invalid of ['cafe\u0301', 'Café', 'Choose café.', 'café\n茶', '**`茶`**', '<img src=x>']) {
    el('reply').type('café');
    assert.equal(el('output').textContent, 'café');
    el('reply').type(invalid);
    assert.equal(el('result').dataset.state, 'declined');
    assert.equal(el('output').textContent, '');
    assert.equal(el('output').hidden, true);
    assert.equal(el('empty').hidden, false);
    assert.equal(el('comparison').textContent, '');
  }
});

test('ID rules preserve leading zeros, allow the missing value and flag incorrect IDs separately', () => {
  const el = open();
  el('fenced-id').click();
  assert.equal(el('mode').value, '--id');
  assert.equal(el('label-rule').hidden, true);
  assert.equal(el('id-hint').hidden, false);
  assert.match(el('reason').textContent, /fence/);
  assert.equal(el('command').textContent, 'npx --ignore-scripts DattaDhebe/ape accept --id "DX-/4/NONE"');
  assert.equal(el('output').textContent, 'DX-0042');
  el('wrong-id').click();
  assert.equal(el('result').dataset.state, 'accepted');
  assert.equal(el('comparison').textContent, 'Differs from source');
  el('short-id').click();
  assert.equal(el('result').dataset.state, 'declined');
  assert.equal(el('comparison').textContent, '');
  el('reply').type('NONE');
  assert.equal(el('output').textContent, 'NONE');
  el('pattern').type('NV-/3/NULL');
  assert.equal(el('output').hidden, true);
  el('reply').type('NV-005');
  assert.equal(el('output').textContent, 'NV-005');
  el('mode').value = '--label';
  el('mode').change();
  assert.equal(el('id-rule').hidden, true);
  assert.equal(el('source').value, '');
  assert.equal(el('output').textContent, '');
  assert.equal(el('labels').value, 'code/infra/review');
});

test('invalid rules clear both command and output, while reply errors keep a valid command', () => {
  const el = open();
  for (const [sample, field, invalid] of [
    ['wrapped', 'labels', 'infra/infra'], ['wrapped', 'labels', 'ok/"x"'], ['fenced-id', 'pattern', 'DX-/0/NONE'],
  ]) {
    el(sample).click();
    assert.equal(el('cli').hidden, false);
    el(field).type(invalid);
    assert.equal(el(field)['aria-invalid'], 'true');
    assert.equal(el('command').textContent, '');
    assert.equal(el('cli').hidden, true);
    assert.equal(el('output').textContent, '');
  }
  el('wrapped').click();
  el('reply').type(' '.repeat(65531) + 'infra');
  assert.equal(el('output').textContent, 'infra');
  el('reply').type('é'.repeat(32769));
  assert.match(el('decision').textContent, /too large/);
  assert.equal(el('output').textContent, '');
  el('reply').type('');
  assert.equal(el('result').dataset.state, 'waiting');
  assert.equal(el('cli').hidden, false);
});
