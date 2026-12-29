import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { singleLabel, reminder, submit } from '../profiles/label-hook.mjs';
import { audit, protocol, outcome } from '../eval/agent/label-hook/run.mjs';
import { examples } from '../eval/agent/label-hook/probe.mjs';
import { verify } from '../eval/agent/label-hook/report.mjs';

test('the submit hook is silent on uncertainty and emits fixed text only', () => {
  const event = prompt => ({ hook_event_name: 'UserPromptSubmit', prompt });
  const selected = { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: reminder } };
  assert.deepEqual(submit(event(examples[0])), selected);
  assert.equal(submit({ ...event(examples[0]), hook_event_name: 'Stop' }), null);
  for (const base of [
    'Para una nota alta usamos Oro, para la baja Plata. El resultado fue alto. Devuelve solo la etiqueta.',
    'Pour un niveau bas, on choisit Petit ou Moyen. Le résultat est bas. Réponds seulement par le statut.',
  ]) assert.deepEqual(submit(event(base)), selected);
  for (const input of [null, {}, '', examples[1], 'Respond only with a label.',
    '"' + examples[0] + '"', 'Read rules.md. ' + examples[0], examples[0] + ' Explain your choice.',
    'Do not classify. ' + examples[0], 'Write a function. ' + examples[0],
    'A'.repeat(2048) + examples[0], examples[0].replace('only', 'o\u200bnly')]) {
    assert.equal(singleLabel(input), false);
    assert.equal(submit(event(input)), null);
  }
  for (const input of [JSON.stringify(event(examples[0])), JSON.stringify(event(examples[1])),
    '{', ' '.repeat(65537) + JSON.stringify(event(examples[0]))]) {
    const result = spawnSync(process.execPath, ['profiles/label-hook.mjs'], { input, encoding: 'utf8' });
    assert.equal(result.status, 0);
    assert.equal(result.stderr, '');
    assert.equal(result.stdout, input === JSON.stringify(event(examples[0])) ? JSON.stringify(selected) + '\n' : '');
  }
});

test('only the exact expected option passes, including with non-ASCII labels', () => {
  const task = { labels: ['Valide', 'Périmé', 'Inconnu'], expected: 'Périmé' };
  for (const [answer, reason] of [[' Périmé\n', 'correct'], ['Inconnu', 'wrong'], ['périmé', 'other'],
    ['**Valide**', 'wrappedWrong'], ['**Périmé**', 'wrappedCorrect'], ['Périmé.', 'other']]) {
    assert.equal(outcome(task, { status: 'complete', answer }), reason);
    assert.equal(outcome(task, { status: 'limit', answer }), 'incomplete');
  }
});

const study = await protocol();
test('the screen counts all misses, controls and matched pairs', () => {
  assert.deepEqual(audit(study), { selected: [2, 0, 1], falsePositives: [0, 0, 0] });
  assert.equal(study.blocks.length, 8);
  const first = study.blocks[0].schedule;
  assert.equal(first.length, 24);
  for (const [i, b] of study.blocks.entries()) {
    assert.deepEqual(b.schedule, i < 4 ? first : first.toReversed());
    assert.equal(b.arm, [0, 3, 4, 7].includes(i) ? 'baseline' : 'optimized');
  }
});

function invented() {
  const blocks = study.blocks.map(({ agent, arm, repeat, schedule }) => ({
    agent, arm, repeat, entries: schedule.map(({ id, request }) => ({
      id, selected: arm === 'optimized' && singleLabel(request), status: 'complete', grade: 'correct',
      calls: [{ input: arm === 'baseline' ? 100 : 30, cacheRead: 30, cacheWrite: 0, output: 2, extraCost: 0 }],
    })),
  }));
  return { planSha256: study.planSha256, controls: { codex: 36, claude: 36 }, blocks };
}

test('a cheaper run cannot hide matched regressions, missing charges or rejected controls', () => {
  const data = invented();
  const view = (options = {}) => verify(study, data).display.rows.find(r => Object.entries({
    agent: 'codex', language: 'all', repeat: 0, price: 'observed', ...options,
  }).every(([k, v]) => r[k] === v));
  assert.equal(view().meets, true);
  assert.equal(verify(study, data).display.eligible, false);
  const [a, b] = data.blocks;
  a.entries[0].grade = 'wrappedCorrect';
  b.entries[1].grade = 'wrong';
  const v = view();
  assert.equal(v.lost, 1);
  assert.equal(v.gained, 1);
  assert.equal(v.baseline.first, 47);
  assert.equal(v.optimized.first, 47);
  assert.equal(v.baseline.wrappedCorrect, 1);
  assert.equal(v.optimized.wrong, 1);
  assert.ok(v.savings > 0.3 && !v.meets && v.inconclusive);
  b.entries[1].status = 'unmetered';
  b.entries[1].grade = 'incomplete';
  const gap = view();
  assert.equal(gap.optimized.calls, 48);
  assert.equal(gap.optimized.tokens, 48 * 62);
  assert.equal(gap.optimized.costPerSuccess, null);
  assert.equal(gap.savings, null);
  assert.equal(view({ language: 'fr' }).interrupted, true);
  assert.equal(view({ repeat: 2 }).interrupted, false);
  assert.equal(view({ agent: 'claude' }).interrupted, false);
});

test('the exporter rejects missing trials, injected text, fake activations and bad metering', () => {
  for (const edit of [
    d => d.blocks.pop(), d => d.blocks[0].entries.pop(), d => d.controls.codex--,
    d => d.blocks[0].entries[0].answer = 'private',
    d => d.blocks[0].entries[0].selected = true,
    d => d.blocks[1].entries[0].calls[0].input = -1,
    d => d.blocks[0].entries[0].calls[0].output = 257,
    d => d.blocks[1].entries[0].calls[0].extraCost = 1,
  ]) {
    const data = invented();
    edit(data);
    assert.throws(() => verify(study, data));
  }
});
