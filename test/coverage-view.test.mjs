import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const read = file => readFileSync(new URL('../docs/compare/' + file, import.meta.url), 'utf8');
const html = read('index.html');

// Run both calculators together. Bind the real field IDs and defaults from
// the page and record when the estimate actually runs.
function page(hash = '', load = true) {
  const nodes = {}, fields = [], calls = [];
  const node = () => ({
    children: [], defaultValue: '', textContent: '',
    get value() { return this._value ?? ''; },
    set value(v) { this._value = String(v); },
    classList: { add() {}, remove() {}, toggle() {} },
    addEventListener(event, fn) { this[event] = fn; },
    append(...items) {
      for (const item of items) if (item.id) nodes[item.id] = item;
      this.children.push(...items);
    },
    replaceChildren(...items) { this.textContent = ''; this.children = items; },
    insertRow() { const row = node(); row.cells = row.children; return row; },
    insertCell: node, createCaption: node, createTHead: node, createTBody: node,
    setAttribute() {}, focus() { this.focused = true; },
  });
  for (const [, tag, id, attrs] of html.matchAll(/<(\w+)[^>]* id="([^"]+)"([^>]*)>/g)) {
    const item = nodes[id] = node();
    item.hidden = attrs.includes('hidden');
    if (tag === 'table') item.tBodies = [node()];
    if (tag === 'select') item.selectedOptions = [{ textContent: 'Billed USD' }];
    if (tag !== 'input') continue;
    item.id = id;
    item.value = item.defaultValue = attrs.match(/value="([^"]+)"/)?.[1] ?? '';
    item.inputMode = attrs.match(/inputmode="([^"]+)"/)?.[1];
    if (id.startsWith('coverage-')) fields.push(item);
  }
  const form = { ...node(), querySelectorAll: () => [] };
  nodes['coverage-inputs'].querySelectorAll = () => fields;
  const document = { getElementById: id => nodes[id], createElement: node,
    querySelector: selector => selector === 'form' && form };
  const env = { document, location: { hash } };
  runInNewContext(read('math.js'), env);
  if (load) {
    runInNewContext(read('coverage.js'), env);
    const calculate = env.coverage;
    env.coverage = data => { calls.push({ ...data }); return calculate(data); };
  }
  runInNewContext(read('view.js'), env);
  const result = nodes['coverage-result'];
  return {
    nodes, calls,
    edit(values) {
      for (const [field, value] of Object.entries(values)) nodes['coverage-' + field].value = String(value);
      nodes['coverage-inputs'].input();
    },
    text: () => result.textContent || result.children.map(c => c.textContent).join(' '),
    run: () => nodes['coverage-run'].click(),
  };
}

const sample = { tasks: 10, passed: 8, spend: 10, selected: 4, selectedPassed: 4, selectedSpend: 5 };

test('the optional estimate runs only on request and remains independent of the measured comparison', () => {
  assert.match(html, /src="coverage\.js" defer>[\s\S]*src="view\.js" defer>/);
  assert.equal(html.match(/<form\b/g).length, 1);
  assert.ok(!page().nodes.coverage.open);
  const ui = page('#coverage');
  assert.equal(ui.nodes.coverage.open, true);
  ui.nodes.example.click();
  const decision = ui.nodes.decision.textContent;
  assert.match(decision, /Target missed/);
  ui.edit(sample);
  assert.equal(ui.calls.length, 0);
  assert.equal(ui.text(), '');
  ui.run();
  assert.deepEqual(ui.calls, [{ ...sample, uses: 200, baselineSetup: 0, optimizedSetup: 0 }]);
  assert.match(ui.text(), /50% lower.*8 of 10.*60%.*optimistic estimate/i);
  ui.edit({ optimizedSetup: 100, uses: 100 });
  assert.equal(ui.text(), '');
  assert.equal(ui.calls.length, 1);
  ui.run();
  assert.match(ui.text(), /50% higher.*out of reach/);
  ui.nodes['coverage-reset'].click();
  assert.equal(ui.text(), '');
  assert.equal(ui.nodes['coverage-tasks'].value, '');
  assert.equal(ui.nodes['coverage-uses'].value, '200');
  assert.equal(ui.nodes.decision.textContent, decision);
  assert.equal(ui.nodes.volume.value, '200');
});

test('zero spend, no passes and no selected spend leave honest estimates', () => {
  const ui = page();
  for (const [changes, expected] of [
    [{ passed: 0, selectedPassed: 0 }, /at least one solved/],
    [{ spend: 0, selectedSpend: 0 }, /positive original cost/],
    [{ selected: 0, selectedPassed: 0, selectedSpend: 0 }, /unchanged.*out of reach/],
    [{ passed: 6, selectedPassed: 0, selectedSpend: 0 }, /40% lower.*10 of 10.*no reduction/],
    [{ selectedSpend: 3 }, /30% lower.*100%/],
  ]) {
    ui.edit({ ...sample, ...changes });
    ui.run();
    assert.match(ui.text(), expected);
    assert.doesNotMatch(ui.text(), /NaN|Infinity/);
  }
});

test('invalid or missing numbers, inconsistent totals and an absent script cannot show savings', () => {
  const ui = page();
  for (const changes of [{ tasks: 0 }, { passed: 3.5 }, { selected: '' }, { spend: '1e3' },
    { uses: 1000000001 }, { selectedSpend: '-1' }, { optimizedSetup: '0.0000000001' }]) {
    ui.edit({ ...sample, ...changes });
    ui.run();
    assert.match(ui.text(), /Enter all fields/);
  }
  assert.equal(ui.calls.length, 0);
  ui.edit({ ...sample, uses: 100, optimizedSetup: 0, selectedPassed: 0 });
  ui.run();
  assert.match(ui.text(), /Check that selected/);
  const missing = page('', false);
  missing.run();
  assert.match(missing.text(), /complete calculator folder/);
});
