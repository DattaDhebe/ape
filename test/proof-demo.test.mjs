import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { repairProof } from '../profiles/repair-proof.mjs';

const read = name => readFileSync(new URL('../docs/reporter/proof.' + name, import.meta.url), 'utf8');
const html = read('html');
const js = read('js');
const contents = node => [node.textContent, ...node.children.map(contents)].filter(x => x !== undefined).join(' ').trim();

function preview(rows) {
  function element() {
    return {
      children: [],
      append(...nodes) { this.children.push(...nodes); },
      replaceChildren(...nodes) { this.children = nodes; },
      addEventListener(type, callback) { this[type] = callback; },
    };
  }
  const ui = Object.fromEntries(Array.from(html.matchAll(/ id="([^"]+)"/g), m => [m[1], element()]));
  for (const id of ['edit', 'group', 'pricing', 'repeat']) {
    ui[id].value = html.split('id="' + id + '"')[1].match(/<option value="([^"]+)"/)[1];
  }
  ui.before.checked = ui.after.checked = false;
  ui.fee.value = '0';
  const document = { getElementById: id => ui[id], createElement: element };
  runInNewContext(js, { document, APE_PROOF: rows });
  return ui;
}

async function verify(automatic, edit, before, after) {
  let tests = 0, manual = 0, minutes = 10, repeats = 3;
  function check() {
    tests++;
    const passed = Number(minutes === 15) + Number(repeats === 3);
    return { total: 2, passed, failed: 2 - passed, skipped: 0, cancelled: 0, todo: 0 };
  }
  const host = repairProof({
    approved: true, automatic, before: true,
    revision: () => String(minutes * 10 + repeats).padStart(64, '0'), check,
  });
  const request = () => host.manual(() => { manual++; return { counts: check() }; });
  if (before) await request();
  await host.save(() => { minutes = 15; repeats = edit === 'fix' ? 3 : 2; });
  if (edit === 'retry') {
    await request();
    await host.save(() => { repeats = 3; });
  }
  if (after) await request();
  const receipt = await host.finish(true);
  return { receipt: receipt?.text ?? 'No report attached.', automatic: tests - manual, manual };
}

test('offline exercise matches real receipts and check counts for 24 repair sequences', async () => {
  assert.match(html, /connect-src 'none'/);
  assert.match(html, /npx --ignore-scripts --package=github:DattaDhebe\/ape ape-proof/);
  assert.doesNotMatch(js, /innerHTML|fetch\(|localStorage|sessionStorage/);
  const ui = preview();
  assert.equal(ui['exercise-view'].hidden, false);
  for (const edit of ['fix', 'break', 'retry']) {
    ui.edit.value = edit;
    for (const before of [false, true]) for (const after of [false, true]) {
      ui.before.checked = before;
      ui.after.checked = after;
      ui.edit.change();
      for (const automatic of [false, true]) {
        const expected = await verify(automatic, edit, before, after);
        const arm = automatic ? 'host' : 'manual';
        assert.equal(ui[arm + '-report'].textContent, expected.receipt);
        assert.equal(parseInt(ui['manual-count'].textContent, 10), expected.manual);
        if (automatic) assert.equal(parseInt(ui['automatic-count'].textContent, 10), expected.automatic);
      }
      const observed = ui.observed.textContent;
      assert.equal(observed.includes('Before save'), before);
      assert.equal(observed.includes('After save'), after);
      assert.equal(observed.includes('Intermediate save'), edit === 'retry');
      assert.equal(ui['host-outcome'].textContent, edit === 'break' ? 'Final check failed' : 'Both results verified');
    }
  }
  ui.reset.click();
  assert.equal(ui['automatic-count'].textContent, '2 host runs');
  assert.equal(ui['manual-count'].textContent, '0 manual runs');
});

const baseline = {
  attempts: 8, passes: 2, observed: 2, working: 4, calls: 11, unknown: 0, manual: 4, automatic: 0, cost: 0.2, full: 0.4,
};
const optimized = { ...baseline, passes: 4, working: 5, manual: 3, automatic: 9, cost: 0.32, full: 1 };
const row = { group: 'code', repeat: 0, agent: 'codex', baseline, optimized, lost: 1, gained: 3, lostFixes: 1 };

test('both setups pay per suite and the comparison crosses at the exact break-even rate', () => {
  const ui = preview([row, { ...row, agent: 'claude', optimized: { ...optimized, manual: 0, automatic: 8 } }]);
  const results = () => contents(ui.tables);
  assert.match(results(), /Codex .*First passes 2 of 8 4 of 8 Working fixes 4 5 Passes with both results seen by model 2 2/);
  assert.match(results(), /20\.00% lower .*1 lost · 3 gained Working fixes lost · 1 Break-even · \$0\.020000/);
  assert.match(results(), /Claude Code .*No break-even price/);
  ui.fee.value = '0.02';
  ui.fee.input();
  assert.match(results(), /Estimated spend \$0\.280000 \$0\.560000 Cost per success \$0\.140000 \$0\.140000 No change/);
  ui.fee.value = '0.1';
  ui.fee.input();
  assert.match(results(), /Cost per success \$0\.300000 \$0\.380000 26\.67% higher/);
  ui.pricing.value = 'full';
  ui.pricing.change();
  assert.match(results(), /Cost per success \$0\.400000 \$0\.550000 37\.50% higher/);
  for (const value of ['', '-1', '1e100', 'NaN']) {
    ui.fee.value = value;
    ui.fee.input();
    assert.match(results(), /Enter a cost/);
    assert.doesNotMatch(results(), /Cost per success/);
  }
});

test('unmetered or zero-pass rounds withhold comparisons, and controls report only variation', () => {
  const ui = preview([
    { ...row, baseline: { ...baseline, cost: null, unknown: 1 } },
    { ...row, repeat: 1, optimized: { ...optimized, passes: 0 } },
    { ...row, repeat: 2, baseline: { ...baseline, passes: 0 } },
    { ...row, repeat: 2, group: 'extraction', optimized: { ...optimized, automatic: 0 } },
  ]);
  const results = () => contents(ui.tables);
  assert.match(results(), /Unmetered calls 1 0 .*Unknown cost · missing usage .*Break-even price unavailable/);
  for (const repeat of ['1', '2']) {
    ui.repeat.value = repeat;
    ui.repeat.change();
    assert.match(results(), /No passes .*Cost per success undefined · zero passes/);
    assert.doesNotMatch(results(), /% lower|NaN|Infinity/);
  }
  ui.group.value = 'extraction';
  ui.group.change();
  assert.match(results(), /Variation · 20\.00% lower/);
  assert.doesNotMatch(results(), /Working fixes|seen by model|Break-even/);
});
