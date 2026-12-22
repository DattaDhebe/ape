import test from 'node:test';
import assert from 'node:assert/strict';
import { protocol } from '../eval/agent/contract/run.mjs';
import { initial, selection } from '../eval/agent/contract/policy.mjs';
import { guidance } from '../eval/agent/workspace/client.mjs';

const study = await protocol();

test('each workload opens a fresh segment once per block, with opposite order on repeat two', () => {
  assert.equal(study.planSha256, 'c3c238638df307358b7f66032e0977719c06a852c97bcf1f43f174054fbc8a1b');
  assert.equal(study.blocks.length, 8);
  assert.equal(study.items.length, 24);
  assert.equal(study.plan.uses, 200);
  assert.equal(study.falseSelections, 1);
  const order = study.blocks[0].schedule;
  for (const [i, block] of study.blocks.entries()) {
    const { agent, arm, repeat, schedule } = block;
    assert.deepEqual(schedule, repeat === 1 ? order : [...order].reverse());
    assert.equal(new Set(schedule.map(t => t.id)).size, 24);
    assert.equal(study.blocks[i ^ 1].agent, agent);
    assert.notEqual(study.blocks[i ^ 1].arm, arm);
    assert.equal(study.blocks[7 - i].agent, agent);
    assert.equal(study.blocks[7 - i].arm, arm);
    const first = schedule.filter((_, j) => j % study.plan.coldEvery === 0);
    assert.deepEqual(first.map(t => t.id.split('-')[1]).sort(), [...study.plan.workloads].sort());
  }
});

test('selection retains project text and the complete ordinary request for every held-out case', () => {
  for (const agent of ['claude', 'codex']) {
    const counts = { code: 0, extraction: 0, classification: 0, writing: 0 };
    for (const t of study.items) {
      const before = selection(agent, 'baseline', t), after = selection(agent, 'optimized', t);
      assert.equal(before.role, null);
      assert.equal(after.request, t.request);
      assert.equal(before.request, t.request);
      assert.equal(before.guide, guidance + '\n');
      if (!after.topic) {
        assert.deepEqual(after, before);
        continue;
      }
      assert.equal(after.topic, t.workload);
      assert.ok(after.role && after.guide.startsWith(before.guide + '\n'));
      counts[after.topic]++;
    }
    assert.deepEqual(counts, { code: 3, extraction: 2, classification: 2, writing: 0 });
  }
});

const item = { request: 'Fix increment.js to add one to every integer. Save it and run tests.' };

test('Codex pairing preserves all developer instructions outside the role and checks adaptation', () => {
  const digest = (arm, other = 'read only', edit) => {
    const turn = selection('codex', arm, item);
    const blocks = [turn.role ?? 'Stock role', other, 'Retain unrelated files.'];
    const packet = { input: blocks.map(text => ({ role: 'developer', content: [{ text }] })) };
    const body = { instructions: blocks.join('\n\n'),
      input: [turn.guide, turn.request].map(text => ({ role: 'user', content: [{ text }] })) };
    edit?.(body);
    const prior = structuredClone(body);
    const result = initial('codex', arm, body, item, packet);
    assert.deepEqual(body, prior);
    return result;
  };
  const standard = digest('baseline');
  assert.equal(digest('optimized'), standard);
  assert.notEqual(digest('optimized', 'edited developer instructions'), standard);
  assert.notEqual(digest('optimized', undefined, body => { body.input[1].content[0].text += ' extra'; }), standard);
  assert.throws(() => digest('optimized', undefined, body => { body.instructions += ' extra'; }));
  assert.throws(() => digest('optimized', undefined, body => { body.input.shift(); }));
});

test('Claude pairing keeps the surrounding system blocks and refuses unrecognized automatic context', () => {
  const turn = selection('claude', 'optimized', item);
  const body = {
    system: [{ text: 'client' }, { text: 'policy' }, { text: turn.role }],
    messages: [{ role: 'user', content: [
      { text: '<system-reminder>\nCodebase and user instructions\n' + turn.guide },
      { text: turn.request },
    ] }],
  };
  const paired = () => initial('claude', 'optimized', body, item);
  const digest = paired();
  assert.equal(body.system[2].text, turn.role);
  body.system[1].text = 'different policy';
  assert.notEqual(paired(), digest);
  body.messages[0].content.splice(1, 0, { type: 'text', text: 'arbitrary context' });
  assert.throws(paired);
  assert.throws(() => initial('claude', 'baseline', body, item));
});

test('fallback compares the original role in both clients', () => {
  for (const agent of ['codex', 'claude']) {
    const other = { request: 'Do that again.' };
    const a = { input: [], system: [{ text: 'one' }] };
    assert.equal(initial(agent, 'baseline', a, other), initial(agent, 'optimized', a, other));
    assert.notEqual(initial(agent, 'baseline', a, other),
      initial(agent, 'optimized', { ...a, system: [{ text: 'two' }] }, other));
  }
});
