import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { ceilingFiles } from '../scripts/export-ceiling.mjs';
import { tables } from '../scripts/report-limits.mjs';
import { published as limits } from '../eval/agent/ceiling/report.mjs';
import { published as notes } from '../eval/agent/gloss/run.mjs';

const read = async name => (await readFile(new URL('../docs/languages/' + name, import.meta.url), 'utf8')).replaceAll('\r\n','\n');
const page = await read('ceiling.html');
const script = await read('ceiling.js');

test('both offline studies, prices and CSV downloads reproduce from public evidence', async () => {
  const files = await ceilingFiles();
  assert.equal(files.size, 4);
  for (const [file, text] of files) {
    assert.equal(await read(file), text, file);
    if (file.endsWith('.csv')) assert.equal(text.trimEnd().split('\n').length, 73);
  }
  assert.match(page, /connect-src 'none'/);
  for (const [dir, study] of [['ceiling', limits], ['gloss', notes]]) {
    const result = await readFile(new URL('../eval/agent/' + dir + '/results.md', import.meta.url), 'utf8');
    assert.equal(result.replaceAll('\r\n','\n'), tables(await study(), dir === 'gloss'));
  }
  assert.doesNotMatch(script, /innerHTML|fetch\(|XMLHttpRequest|localStorage|sessionStorage/);
});

function element(tag) {
  return { tag, textContent: '', children: [], attributes: {},
    setAttribute(name, value) { this.attributes[name] = value; },
    getAttribute(name) { return this.attributes[name]; },
    addEventListener(name, fn) { this[name] = fn; },
    append(...items) { this.children.push(...items); },
    replaceChildren(...items) { this.children = items; } };
}

test('all filters, both studies, and a direct link to the note show the correct paired totals', async () => {
  const ids = new Map([...page.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => [id, element('div')]));
  const el = id => ids.get(id);
  for (const [, id, v] of page.matchAll(/<select id="([^"]+)"><option value="([^"]+)"/g)) el(id).value = v;
  const location = { hash: '#gloss' };
  const window = element('window');
  const document = { getElementById: el, createElement: element };
  runInNewContext([await read('ceiling-data.js'), await read('gloss-data.js'), script].join('\n'), { location, window, document });
  assert.equal(el('csv').href, 'gloss.csv');
  for (const [hash, data, file] of [['#limits', window.apeCeiling, 'ceiling.csv'], ['#gloss', window.apeGloss, 'gloss.csv']]) {
    location.hash = hash;
    window.hashchange();
    assert.equal(el('csv').href, file);
    assert.equal(data.length, 72);
    for (const group of data) for (const price of ['full', 'discounted']) {
      for (const name of ['agent','task','language','repeat']) el(name).value = String(group[name]);
      el('price').value = price;
      el('price').change();
      const cost = price === 'full' ? 'fullPerSuccess' : 'perSuccess';
      const cards = el('charts').children;
      assert.equal(cards.length, 4);
      for (const [i, arm] of [group.baseline,group.optimized].entries()) {
        const value = n => cards[n].children[i+1].children[1].textContent;
        assert.equal(value(0), arm.first + ' / ' + arm.attempts);
        assert.equal(value(1), arm.success + ' / ' + arm.attempts);
        assert.equal(value(2), arm.tokens.toLocaleString('en-US'));
        assert.equal(value(3), arm[cost] === null ? '—' : '$' + arm[cost].toFixed(7));
        assert.equal(el('ledger').children.at(-1).children[i+1].textContent, value(3));
      }
      assert.doesNotMatch(el('headline').textContent, /undefined|NaN|Infinity/);
      if (group.lost || group.firstLost) assert.match(el('verdict').textContent, /failed the accuracy check/);
    }
  }
});
