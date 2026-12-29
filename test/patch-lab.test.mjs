import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { mount } from '../docs/reporter/patch-lab.mjs';
import { exportLab } from '../scripts/export-patch-lab.mjs';
import { singleEdits } from '../integrations/patch-search/review.mjs';

const read = name => readFile(new URL('../docs/reporter/patch-lab.' + name, import.meta.url), 'utf8');
const html = await read('html');

function element() {
  const attributes = {};
  return {
    children: [],
    get textContent() {
      return this.children.map(child => typeof child === 'string' ? child : child.textContent).join('');
    },
    set textContent(text) { this.children = text ? [text] : []; },
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
    setAttribute(key, value) { attributes[key] = value; },
    getAttribute(key) { return attributes[key]; },
    addEventListener(type, handler) { this[type] = handler; },
  };
}

async function page() {
  const ids = Array.from(html.matchAll(/\bid="([^"]+)"/g), match => match[1]);
  assert.equal(ids.length, new Set(ids).size);
  const ui = Object.fromEntries(ids.map(id => [id, element()]));
  await mount({ createElement: element, getElementById: id => ui[id] });
  assert.ok(!ui.lab.hidden && ui.fallback.hidden);
  return ui;
}

test('the exercise allows only fixed copies and uses local modules without sending data', async () => {
  const script = await read('mjs');
  assert.match(html, /connect-src 'none'/);
  assert.match(html, /script-src 'self'/);
  assert.match(html, /<script type="module" src="patch-lab\.mjs"><\/script>/);
  await exportLab(true);
  assert.ok(html.includes('github.com/DattaDhebe/ape/tree/main/eval/agent/patch-search/'));
  assert.doesNotMatch(html, /<(?:input|textarea|form|iframe)|contenteditable|(?:src|action)="https?:/i);
  assert.match(script, /import \{ findPatch \} from '\.\.\/patch-search\/review\.mjs'/);
  assert.doesNotMatch(script, /\beval\s*\(|\bFunction\s*\(|innerHTML|fetch\(|sendBeacon|localStorage|sessionStorage/);
});

test('each displayed copy matches the parser and its five check results, including both rechecks', async () => {
  const ui = await page();
  for (const [name, original, probes, scores] of [
    ['room', 3, 6, [5, 2, 0]],
    ['band', 2, 4, [5, 3, 5]],
    ['fare', 2, 2, [0]],
  ]) {
    ui[name].click();
    assert.equal(ui[name].getAttribute('aria-pressed'), 'true');
    assert.equal(ui.probes.textContent, probes + ' runs of 5 tests');
    assert.equal(ui['original-score'].textContent, original + ' / 5 passed');
    const source = ui.original.textContent;
    const edits = singleEdits(source);
    const buttons = ui.edits.children;
    assert.equal(buttons.length, scores.length);
    assert.equal(edits.length, buttons.length);
    for (const [i, button] of buttons.entries()) {
      button.click();
      assert.equal(button.getAttribute('aria-pressed'), 'true');
      assert.equal(buttons.filter(b => b.getAttribute('aria-pressed') === 'true').length, 1);
      assert.equal(ui.original.textContent, source);
      assert.equal(ui.copy.textContent, edits[i].candidate);
      assert.equal(ui['copy-score'].textContent, scores[i] + ' / 5 passed');
      assert.equal(ui.focused.children.length, 3);
      assert.equal(ui.regression.children.length, 4);
      const rows = [ui.focused, ui.regression].flatMap(group => group.children.slice(1));
      const marks = rows.map(row => row.children[3].className === 'pass');
      assert.equal(marks.filter(Boolean).length, scores[i]);
      assert.deepEqual(button.children[2].children.map(el => el.className === 'yes'), marks);
    }
  }
});

test('additional inputs distinguish a tie without overriding the search or editing the original', async () => {
  const ui = await page();
  assert.match(ui.decision.textContent, /One edit/);
  assert.match(ui.reason.textContent, /changing <= to < at line 2/);
  ui.reveal.click();
  assert.equal(ui.reveal.getAttribute('aria-expanded'), 'true');
  assert.match(ui.lesson.textContent, /3 of 3/);
  ui.band.click();
  assert.ok(ui.verification.hidden);
  assert.equal(ui.reveal.getAttribute('aria-expanded'), 'false');
  assert.equal(ui.decision.textContent, 'No suggestion');
  assert.match(ui.reason.textContent, /floor and trunc/);
  ui.reveal.click();
  assert.equal(ui.independent.children.length, 4);
  assert.match(ui.copy.textContent, /Math\.trunc/);
  assert.match(ui.lesson.textContent, /1 of 3/);
  ui.edits.children[0].click();
  assert.match(ui.copy.textContent, /Math\.floor/);
  assert.match(ui.lesson.textContent, /3 of 3/);
  assert.equal(ui.decision.textContent, 'No suggestion');
  assert.match(ui.original.textContent, /Math\.ceil/);
  ui.reveal.click();
  assert.ok(ui.verification.hidden);
  ui.fare.click();
  assert.equal(ui.decision.textContent, 'No suggestion');
  assert.match(ui.reason.textContent, /No replacement passed/);
  ui.reveal.click();
  assert.match(ui.lesson.textContent, /0 of 3/);
  assert.match(ui.lesson.textContent, /10 to 15/);
});
