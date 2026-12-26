import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { setupStudy } from '../docs/defer/study.mjs';

const html = readFileSync(new URL('../docs/defer/index.html', import.meta.url), 'utf8');
const arm = { attempts: 8, passes: 3, calls: 12, unknown: 0, lookups: 0, eligible: 4, cost: 0.12, full: 0.24 };
const row = {
  agent: 'codex', group: 'all', repeat: 0, lost: 1, gained: 2, baseline: arm,
  optimized: { ...arm, passes: 4, cost: 0.08, full: 0.4, lookups: 3 },
};

function study(results) {
  const element = () => ({
    children: [],
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
    addEventListener(type, callback) { this[type] = callback; },
  });
  const ui = Object.fromEntries(Array.from(html.matchAll(/ id="([^"]+)"/g), match => [match[1], element()]));
  for (const id of ['group', 'pricing', 'repeat']) {
    ui[id].value = html.split('id="' + id + '"')[1].match(/<option value="([^"]+)"/)[1];
  }
  setupStudy({ getElementById: id => ui[id], createElement: element }, results);
  return ui;
}

const contents = node => [node.textContent, ...node.children.map(contents)].filter(x => x !== undefined).join(' ').trim();

test('two study clients show per-success spend, lost passes and relevant reads at both prices', () => {
  const ui = study([row, { ...row, agent: 'claude', lost: 0, gained: 0, optimized: arm }]);
  assert.equal(ui['study-view'].hidden, false);
  assert.equal(ui['study-fallback'].hidden, true);
  const [codex, claude] = ui.comparison.children.map(contents);
  assert.match(codex, /Codex .*First passes 3 of 8 4 of 8/);
  assert.match(codex, /Cost per success \$0\.040000 \$0\.020000 50\.00% lower/);
  assert.match(codex, /1 lost · 2 gained/);
  assert.match(codex, /3 of 4 deferred attempts/);
  assert.match(claude, /Claude Code .*No change in cost per success/);
  assert.match(claude, /Inconclusive.*interrupted repair/);
  assert.doesNotMatch(codex, /interrupted repair/);
  ui.pricing.value = 'full';
  ui.pricing.change();
  assert.match(contents(ui.comparison), /Cost per success \$0\.080000 \$0\.100000 25\.00% higher/);
});

test('filter changes suppress stale savings if usage is missing or either setup has zero passes', () => {
  const ui = study([
    row,
    { ...row, group: 'writing', baseline: { ...arm, passes: 0 } },
    { ...row, group: 'writing', repeat: 1, optimized: { ...arm, passes: 0 } },
    { ...row, group: 'writing', repeat: 2, baseline: { ...arm, unknown: 1, cost: null, full: null } },
    { ...row, group: 'ordinary', repeat: 2, optimized: { ...arm, eligible: 0, cost: null } },
  ]);
  ui.group.value = 'writing';
  ui.group.change();
  assert.match(contents(ui.comparison), /Cost per success No passes .*Savings undefined/);
  ui.repeat.value = '1';
  ui.repeat.change();
  assert.match(contents(ui.comparison), /No passes Savings undefined/);
  ui.repeat.value = '2';
  ui.repeat.change();
  assert.match(contents(ui.comparison), /Missing usage 1 0 .*Savings unknown/);
  ui.group.value = 'ordinary';
  ui.group.change();
  const current = contents(ui.comparison);
  assert.match(current, /Savings unknown .*No request in this group needed a reference/);
  assert.doesNotMatch(current, /NaN|Infinity|% lower|% higher/);
});
