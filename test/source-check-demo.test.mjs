import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const read = ext => readFileSync(new URL('../docs/reporter/source-check.' + ext, import.meta.url), 'utf8');
const html = read('html'), script = read('js');
const text = el => [el.textContent, ...el.children.map(text)].filter(Boolean).join(' ');
const row = (language, group, request, expected, before, after) => ({
  language, group, request, expected, before, after, workload: group === 'document' ? 'writing' : null,
});
const data = [
  { id: 'approved', before: 'Earlier selector', label: 'Source phrase', rows: [
    row('es', 'document', 'Lee a.md.', 'a.md', null, 'a.md'),
    row('es', 'inline', 'Usa solo mi texto.', null, null, null),
  ] },
  { id: 'reading', before: 'Source phrase', label: 'Requested answer', rows: [
    row('en', 'document', 'Read a.md.', 'a.md', null, 'a.md'),
    row('fr', 'document', 'Lis b.md.', 'b.md', 'b.md', null),
    row('en', 'document', 'Read c.md.', 'c.md', null, 'd.md'),
    row('es', 'repair', 'Corrige el código.', null, null, null),
    row('fr', 'control', 'Pièce jointe <salon/stands.md>', null, null, 'salon/stands.md'),
  ] },
  { id: 'whole-read', before: 'Requested answer', label: 'Whole file', rows: [
    row('en', 'control', 'Wait for approval.', null, null, 'photos/credits.md'),
    row('es', 'control', 'Mejor déjalo.', null, null, 'coro/salas.txt'),
    row('fr', 'document', 'Lis d.md en entier.', 'd.md', null, 'd.md'),
  ] },
];

function page(sourceChecks = data) {
  const ui = {};
  const element = tag => ({
    tag, children: [], hidden: tag.includes(' hidden'),
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
    addEventListener(event, fn) { this[event] = fn; },
    setAttribute(name, value) { this[name] = value; },
  });
  for (const [tag, id] of html.matchAll(/<[^>]*\bid="([^"]+)"[^>]*>/g)) {
    assert.ok(!Object.hasOwn(ui, id), id);
    ui[id] = element(tag);
  }
  for (const [, id, options] of html.matchAll(/<select id="([^"]+)">([\s\S]*?)<\/select>/g)) {
    const values = Array.from(options.matchAll(/<option value="([^"]*)">/g), m => m[1]);
    Object.defineProperty(ui[id], 'selectedIndex', { set(i) { this.value = values[i]; } });
    ui[id].selectedIndex = 0;
  }
  const document = { getElementById: id => ui[id], createElement: element };
  runInNewContext(script, { sourceChecks, document });
  return ui;
}

test('published synthetic examples reproduce the three frozen results and expose all 162 distinct requests', () => {
  const file = new URL('../docs/reporter/source-check-data.js', import.meta.url);
  const ui = page(runInNewContext(readFileSync(file, 'utf8') + '\nsourceChecks'));
  const [a, b, c] = ui.metrics.children;
  assert.match(text(a), /Correct file 1\/9 2\/9 Missed file 8\/9 7\/9 Wrong file 0\/9 0\/9 Extra file 0\/45 0\/45/);
  assert.match(text(b), /Correct file 0\/9 3\/9 Missed file 9\/9 6\/9 Wrong file 0\/9 0\/9 Extra file 0\/45 1\/45/);
  assert.match(text(c), /Correct file 1\/9 4\/9 Missed file 8\/9 5\/9 Wrong file 0\/9 0\/9 Extra file 1\/45 2\/45/);
  assert.equal(ui.screen.value, 'whole-read');
  assert.equal(ui.deferred.hidden, false);
  assert.equal(ui.cancelled.hidden, true);
  assert.match(ui.request.textContent, /once the editor signs off/);
  ui.next.click();
  assert.equal(ui.deferred.hidden, true);
  assert.equal(ui.cancelled.hidden, false);
  assert.match(ui.request.textContent, /Mejor déjalo/);
  const seen = new Set();
  for (const id of ['whole-read','reading', 'approved']) {
    ui.screen.value = id;
    ui.filters.change();
    assert.equal(ui.attachment.hidden, id !== 'reading');
    for (let i = 0; i < 54; i++) {
      if (i) ui.next.click();
      assert.equal(ui.next.disabled, i === 53);
      seen.add(ui.request.textContent);
    }
  }
  assert.equal(seen.size, 162);
  ui.screen.value = 'whole-read';
  for (const [lang, correct, extra] of [['en',0,1], ['es',2,1], ['fr',2,0]]) {
    ui.language.value = lang;
    ui.language.change();
    const metrics = text(ui.metrics.children[2]);
    assert.ok(metrics.includes('Correct file ' + (lang === 'en' ? 1 : 0) + '/3 ' + correct + '/3'));
    assert.ok(metrics.includes('Extra file ' + (lang === 'en' ? 1 : 0) + '/15 ' + extra + '/15'));
  }
});

test('independent comparisons keep document and no-document denominators separate', () => {
  const ui = page();
  assert.equal(ui.missing.hidden, true);
  const [first, second] = ui.metrics.children;
  assert.match(text(first), /Earlier selector Source phrase Correct file 0\/1 1\/1/);
  assert.match(text(second), /Correct file 1\/3 1\/3 Missed file 2\/3 1\/3 Wrong file 0\/3 1\/3 Extra file 0\/2 1\/2/);
  ui.screen.value = 'reading';
  ui.language.value = 'fr';
  ui.language.change();
  assert.match(text(ui.metrics.children[0]), /No cases/);
  assert.match(text(ui.metrics.children[1]), /Correct file 1\/1 0\/1 .*Extra file 0\/1 1\/1/);
  assert.match(text(ui.matched), /1 of 2/);
});

test('the extra choice opens first with its explanation and previous and next stay in bounds', () => {
  const ui = page();
  ui.screen.value = 'reading';
  ui.filters.change();
  assert.match(text(ui.matched), /1 of 5 · French · Negative control · Extra file/);
  assert.equal(ui.previous.disabled, true);
  assert.equal(ui.attachment.hidden, false);
  assert.equal(ui.request.lang, 'fr');
  assert.equal(ui.request.textContent, 'Pièce jointe <salon/stands.md>');
  assert.match(text(ui.choices), /Expected No file .*Requested answer salon\/stands.md Extra file/);
  ui.next.click();
  assert.equal(ui.attachment.hidden, true);
  assert.match(text(ui.choices), /Expected c.md .*Requested answer d.md Wrong file/);
  ui.previous.click();
  assert.equal(ui.attachment.hidden, false);
  assert.equal(data[1].rows[0].expected, 'a.md');
});

test('empty intersections hide the example, and reset restores the full comparison', () => {
  const ui = page();
  ui.language.value = 'es';
  ui.language.change();
  ui.screen.value = 'approved';
  ui.group.value = 'inline';
  ui.result.value = 'none';
  ui.filters.change();
  assert.match(text(ui.matched), /1 of 1 · Spanish · Inline data · Correctly chose no file/);
  assert.equal(ui.next.disabled, true);
  ui.result.value = 'wrong';
  ui.filters.change();
  assert.match(text(ui.matched), /No matching requests/);
  assert.ok(ui.cases.hidden && ui.previous.disabled && ui.next.disabled);
  ui.reset.click();
  assert.equal(ui.cases.hidden, false);
  assert.match(text(ui.matched), /1 of 3/);
  assert.equal(ui.screen.value, 'whole-read');
  assert.ok(!ui.deferred.hidden && ui.cancelled.hidden && ui.attachment.hidden);
  assert.match(text(ui.metrics), /Extra file 0\/2 1\/2/);
});

test('examples load locally as text and missing data leaves the static results available', () => {
  assert.match(html, /connect-src 'none'/);
  assert.match(html, /src="source-check-data\.js" defer>[\s\S]*src="source-check\.js" defer>/);
  assert.doesNotMatch(html, /<(?:form|textarea|input|iframe)|src="https?:|rel="stylesheet" href="https?:/);
  assert.doesNotMatch(script, /innerHTML|fetch\(|sendBeacon|XMLHttpRequest|localStorage|sessionStorage/);
  for (const bad of [null, [], data.slice(0, 1), data.slice(0, 2)]) {
    const ui = page(bad);
    assert.ok(!ui.missing.hidden && !ui.method.hidden && ui.results.hidden && ui.examples.hidden);
  }
});
