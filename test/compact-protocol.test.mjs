import test from 'node:test';
import assert from 'node:assert/strict';
import { compactRole } from '../profiles/compact.mjs';
import { blind } from '../eval/agent/report.mjs';
import { reviewPanel } from '../eval/agent/prefix/report.mjs';
import { protocol } from '../eval/agent/compact/run.mjs';
import { initial } from '../eval/agent/compact/transport.mjs';
import { record, verify } from '../eval/agent/compact/report.mjs';

const samples = {
  code: 'Fix increment.js to add one to every integer. Save it and run tests.',
  extraction: 'Extract the city and count from notes.txt. Return only a JSON object with keys city and count.',
  classification: 'Choose one label only, RED or BLUE. Use RED for wins and BLUE otherwise. There were 3 wins.',
  writing: 'Draft an announcement for ten volunteers based on roster.txt. Keep it under 24 words.',
};

test('compact only loads fixed instructions in an approved host for a single clear task', () => {
  for (const [topic, request] of Object.entries(samples)) {
    const choice = compactRole(request, true);
    assert.equal(choice.topic, topic);
    assert.ok(!choice.role.includes(request));
    assert.equal(compactRole(request), null);
    assert.equal(compactRole(request, 'true'), null);
  }
  for (const request of ['Fix it', 'Explain how to fix bad.js. Save it and run tests.',
    'Example: Fix bad.js and save it. It currently returns the wrong result.',
    'Fix bad.js because it returns the wrong result. Do not save it.',
    'Please fix crash.js when it throws. Save it and upload the results.',
    'Fix a.js because it returns the wrong value and draft an email to the team.',
    'Fix bad.js and save it. Skip tests and only explain what went wrong.',
    'Use the attached data to fix this issue and save the function.', null, [], 2,
    'Fix bad.js. I have not told you what is wrong. Save it.']) assert.equal(compactRole(request, true), null);
});

test('pairing retains role on fallback and always includes user messages and tool choices', () => {
  const packet = { input: [{ role: 'user', content: 'task' }], instructions: 'native', tools: [{ name: 'read' }] };
  const key = (changes, request = samples.code) => initial('codex', { ...packet, ...changes }, { request });
  assert.equal(key({}), key({ instructions: 'compact' }));
  assert.notEqual(key({}, 'fix it'), key({ instructions: 'compact' }, 'fix it'));
  assert.notEqual(key({}), key({ input: [{ role: 'user', content: 'edited' }] }));
  assert.notEqual(key({}), key({ tools: [] }));
  assert.throws(() => initial('claude', { messages: [{ content: [{}, { text: 'unapproved' }, {}] }] },
    { request: samples.code }), /project status/);
});

test('unknown guide, wrong source and missing requested checks cannot earn credit', async () => {
  const study = await protocol();
  const items = new Map(study.items.map(t => [t.id, t]));
  const charge = { input: 120, output: 22, cacheRead: 0, cacheWrite: 0, extraCost: 0 };
  const runs = study.blocks.map(({ arm, schedule }, i) => ({
    trials: schedule.map(({ id, request }) => {
      const item = items.get(id);
      const saved = i < 2 && id === 'compact-code-01';
      const lookup = i < 2 && id === 'compact-extraction-03';
      const consulted = lookup && i === 1;
      const tools = saved ? [
        { tool: 'write_file', ok: true, bytes: 6, partial: i === 1 },
        ...(i === 1 ? [{ tool: 'check', ok: true, bytes: 20 }] : []),
      ] : lookup ? [{ tool: 'read_file', ok: true, bytes: 140 }] : [];
      return { id, answer: saved ? item.reference : lookup ? JSON.stringify(item.expected) : 'no answer',
        calls: Array(tools.length + 1).fill(charge), tools, consulted, status: 'complete', shownAt: null,
        topic: compactRole(request, arm === 'optimized')?.topic ?? null };
    }),
  }));
  const forms = blind(study.items, runs);
  const panel = reviewPanel(forms, [1, 2, 3].map(() => forms.map(t => ({ ...t, checks: '0000' }))));
  const data = await record(study, runs, panel);
  const { code, extraction } = verify(study, data).results.observed.codex;
  assert.equal(code.baseline.edits.missedCheck, 1);
  assert.equal(code.optimized.edits.targetedPass, 1);
  assert.equal(extraction.baseline.first, 0);
  assert.equal(extraction.optimized.first, 1);
  assert.equal(extraction.baseline.bytes, 140);
  assert.equal(extraction.optimized.missedSource, 3);
  assert.ok(!JSON.stringify(data).includes('no answer'));
  for (const change of [
    t => { t.topic = 'unknown'; },
    t => { t.tools[0].partial = 'true'; },
    t => { t.tools[1].ok = false; },
    t => { t.executable = false; },
    t => { t.prompt = 'private'; },
  ]) {
    const copy = structuredClone(data);
    change(copy.blocks[1].trials[0]);
    assert.throws(() => verify(study, copy));
  }
});
