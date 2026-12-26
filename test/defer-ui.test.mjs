import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { setupPreview } from '../docs/defer/app.mjs';
import { deferGuide } from '../docs/defer/guide.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const rule = read('profiles/coding.md').trim();
const html = read('docs/defer/index.html');

function preview() {
  const element = () => ({
    dataset: {}, children: [], focus() {},
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
    addEventListener(type, callback) { this[type] = callback; },
  });
  const ui = Object.fromEntries(Array.from(html.matchAll(/ id="([^"]+)"/g), m => [m[1], element()]));
  ui.agent.value = 'codex';
  setupPreview({ getElementById: id => ui[id], createElement: element });
  return ui;
}

function compare(ui, selected) {
  const { root, files } = deferGuide(ui.source.value, selected);
  const active = root + (root.endsWith('\n') ? '\n' : '\n\n') + rule + '\n';
  const all = active + Object.values(files).join('');
  assert.deepEqual(ui.files.children.map(detail => detail.children[1].textContent), [active, ...Object.values(files)]);
  assert.equal(ui.original.value, Buffer.byteLength(ui.source.value));
  assert.equal(ui.scoped.value, Buffer.byteLength(active));
  assert.equal(ui.all.value, Buffer.byteLength(all));
  assert.ok(ui.all.value > ui.original.value && ui.scoped.value < ui.original.value);
  assert.equal(ui.bars.hidden, false);
  assert.equal(ui.approval.hidden, false);
}

test('local guide demo uses the CLI transform and coding rule for every selectable guide', () => {
  assert.match(html, /connect-src 'none'/);
  assert.doesNotMatch(read('docs/defer/app.mjs'), /innerHTML|fetch\(|localStorage|sessionStorage/);
  const ui = preview();
  compare(ui, [1, 2]);
  assert.equal(ui.demo.hidden, false);
  ui.choices.children[0].children[0].checked = false;
  ui.choices.change();
  for (const client of ['codex', 'claude', 'gemini', 'both']) {
    ui.agent.value = client;
    ui.agent.change();
    compare(ui, [2]);
    assert.equal(ui.both.hidden, client !== 'both');
    assert.equal(ui.command.textContent,
      'npx --ignore-scripts github:DattaDhebe/ape defer --agent ' + client + ' --sections 2');
  }
});

test('guide edits require fresh choices and keep the command independent of pasted text', () => {
  const ui = preview();
  ui.source.value = '# Keep me\n## café & run --apply something\n' + 'é'.repeat(450) + '\n';
  ui.source.input();
  assert.equal(ui.bars.hidden, true);
  const box = ui.choices.children[0].children[0];
  assert.equal(box.checked, false);
  box.checked = true;
  ui.choices.change();
  compare(ui, [1]);
  assert.match(ui.command.textContent, /--agent codex --sections 1$/);
  assert.doesNotMatch(ui.command.textContent, /café|--apply/);
  for (const text of ['## Import\n@AGENTS.md', 'Missing headings', rule.replace(' ', '\n'), '', '## Example\n' + 'a'.repeat(32768)]) {
    ui.source.value = text;
    ui.source.input();
    assert.equal(ui.bars.hidden, true);
    assert.equal(ui.approval.hidden, true);
    assert.equal(ui.files.children.length, 0);
    assert.equal(ui.choices.children.length, 0);
    assert.doesNotMatch(ui.command.textContent, /--sections|--apply/);
  }
  ui.sample.click();
  compare(ui, [1, 2]);
  ui.clear.click();
  assert.equal(ui.source.value, '');
  assert.equal(ui.files.children.length, 0);
});

test('a larger guide gets a warning and only the inventory command', () => {
  const ui = preview();
  ui.source.value = '## Example\nA.';
  ui.source.input();
  ui.choices.children[0].children[0].checked = true;
  ui.choices.change();
  assert.ok(ui.scoped.value > ui.original.value);
  assert.match(ui.status.textContent, /Keep the original/);
  assert.equal(ui.approval.hidden, true);
  assert.doesNotMatch(ui.command.textContent, /--sections|--apply/);
});
