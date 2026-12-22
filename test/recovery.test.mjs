import assert from 'node:assert/strict';
import test from 'node:test';
import { repairFeedback } from '../profiles/repair-feedback.mjs';
import { practice } from '../examples/repair-host.mjs';
import { protocol, source } from '../eval/agent/readback/run.mjs';
import { firstCue, opportunity } from '../eval/agent/readback/opportunity.mjs';

const file = 'src/change.js';
const counts = (passed, failed = 3 - passed) => ({ total: passed + failed, passed, failed, skipped: 0, todo: 0, cancelled: 0 });
const result = { isError: false, content: [{ type: 'text', text: 'Saved.' }] };
const reminder = /Compare a failing case/;
const quiet = text => assert.doesNotMatch(text, reminder);

function sequence(runs, options = {}) {
  let calls = 0;
  const check = (...args) => {
    assert.deepEqual(args, []);
    return runs[calls++];
  };
  const host = repairFeedback({ approved: true, recovery: true, check, target: file, ...options });
  const perform = async (tool = 'write_file', path = file, reply = result) =>
    (await host.afterTool(tool, path, reply)).result.content[0].text;
  return { ...host, perform, calls: () => calls };
}

test('compare the current fixed suite once without hiding failures or adding a run', async () => {
  const host = sequence([counts(1), counts(2), counts(2), counts(0), counts(3)]);
  quiet(await host.perform('read_file'));
  quiet(await host.perform()); // More passed, but the suite is still failing.
  quiet(await host.perform('write_file', 'ignored.js'));
  quiet(await host.perform('write_file', file, { ...result, isError: true }));
  assert.match(await host.perform(), /^Saved\.\nProject tests .*FAIL.*\nThe pass count stayed the same\. Compare a failing case/);
  quiet(await host.perform());
  assert.match(await host.perform(), /PASS/);
  assert.equal(host.calls(), 5);
  assert.equal(result.content[0].text, 'Saved.');
});

test('a manual result can supply a comparison and never causes a second initial test', async () => {
  const host = sequence([counts(0)]);
  const original = counts(2);
  host.tested(original);
  original.passed = 0;
  quiet(await host.perform('read_file'));
  assert.match(await host.perform(), /The pass count fell\. Compare a failing case/);
  assert.equal(host.calls(), 1);
  host.close();
  assert.equal(await host.perform(), 'Saved.');
});

test('unknown, skipped, changed, improved or passing runs have no recovery note', async () => {
  let getters = 0;
  const unsafe = { ...counts(1), get passed() { getters++; return 1; } };
  for (const manual of [undefined, null, {}, unsafe, new Proxy(unsafe, { get() { getters++; } }),
    { ...counts(2), path: 'private' }, counts(3), counts(0), counts(2, 2),
    ...['todo', 'skipped', 'cancelled'].map(k => ({ ...counts(1), [k]: 1, failed: 1 }))]) {
    const host = sequence([counts(2), counts(1)]);
    quiet(await host.perform('read_file'));
    host.tested(manual);
    quiet(await host.perform());
  }
  assert.equal(getters, 0);
  for (const after of [counts(1, 1), counts(3), { ...counts(1), failed: 1, skipped: 1 }]) {
    const host = sequence([counts(2), after]);
    quiet(await host.perform('read_file'));
    quiet(await host.perform());
  }
});

test('only explicit opt-in can change a response and crossed or invalid checks disable feedback', async () => {
  for (const options of [{ recovery: undefined }, { recovery: 'true' }, { approved: false }, { check: null }]) {
    const host = sequence([counts(1), counts(1)], options);
    quiet(await host.perform('read_file'));
    quiet(await host.perform());
  }
  const bad = sequence([counts(2), { ...counts(2), error: 'private details' }, counts(1)]);
  await bad.perform('read_file');
  assert.equal(await bad.perform(), 'Saved.');
  assert.equal(await bad.perform(), 'Saved.');
  assert.equal(bad.calls(), 2);
  const host = sequence([counts(2)]);
  assert.deepEqual(await Promise.all([host.perform(), host.perform()]), ['Saved.', 'Saved.']);
  assert.equal(host.calls(), 1);
});

test('a different failed test with the same pass count triggers only the count comparison', async () => {
  for (const mode of [true, false]) {
    const host = practice(true, mode);
    const path = 'reminders.json';
    await host.call('check');
    const write = async repeats => (await host.call('write_file',
      { path, content: JSON.stringify({ minutes: 15, repeats }) })).content[0].text;
    const text = await write(5);
    assert.equal(reminder.test(text), mode);
    assert.match(text, /FAIL/);
    assert.doesNotMatch(text, /same test|same error/);
    quiet(await write(2));
    assert.match(await write(3), /PASS/);
    host.close();
  }
});

test('the opt-in host and timing analysis agree across all 24 fixed repair histories', async () => {
  const study = await protocol();
  const ledger = JSON.parse(await source('evidence.json'));
  opportunity(study, ledger); // Verify the underlying observations before replay.
  const actions = [];
  for (const { arm, trials } of ledger.blocks) {
    if (arm !== 'optimized') continue;
    for (const { id, tools } of trials) {
      const task = study.items.find(t => t.id === id);
      if (task.workload !== 'code') continue;
      const total = task.report === 'focus' ? 8 : 57;
      const summary = a => counts(a.passes, total - a.passes);
      const runs = tools.filter(a => a.via).map(summary);
      const host = sequence(runs);
      let trigger;
      for (const [i, a] of tools.entries()) {
        if (a.tool === 'check' && !a.via && Number.isInteger(a.passes)) host.tested(summary(a));
        if (!(a.target || a.tool === 'write_file' && a.ok)) continue;
        if (reminder.test(await host.perform(a.tool))) {
          assert.equal(trigger, undefined);
          trigger = tools[i + 1];
          assert.equal(trigger.via, 'save');
        }
      }
      assert.equal(host.calls(), runs.length);
      assert.equal(trigger ?? null, firstCue(tools, 'early'));
      actions.push(!!trigger);
      host.close();
    }
  }
  assert.equal(actions.length, 24);
  assert.equal(actions.filter(Boolean).length, 12);
});
