import assert from 'node:assert/strict';
import test from 'node:test';
import { diagnose as check, workbench } from '../eval/agent/label-hook/previous.mjs';

// Synthesize replies against the public call and tool histories. These are
// deliberately different examples of failed deliveries, never original text.
const context = await workbench();
const diagnose = options => check(context, options);
const examples = ['Used', '**Individual**', '`Couleur`', '```text\nM\n```', 'Recogido', 'private example'];
function mock(study, block) {
  const { trials } = context.blocks[study.blocks.indexOf(block)];
  return { trials: trials.map(({ id, status, calls, tools }) => ({
    id, status, calls, tools, answer: id.includes('classification') ? examples[Number(id.at(-1)) - 1] : '',
  })) };
}

test('workbench label diagnosis preserves wrong choices, wrappers and missing source receipts separately', async () => {
  const result = await diagnose({ read: mock });
  const { rows, totals } = result;
  assert.equal(rows.length, 72);
  assert.equal(totals.length, 6);
  assert.deepEqual(totals[0], {
    agent: 'codex', arm: 'baseline', attempts: 12, correct: 0, wrong: 4,
    wrappedCorrect: 4, wrappedWrong: 2, other: 2, incomplete: 0, missingSource: 6, wrappedCorrectMissingSource: 2,
  });
  for (const g of totals) {
    const received = g.agent === 'claude' && g.arm !== 'baseline';
    assert.equal(g.missingSource, received ? 0 : 6);
    assert.equal(g.wrappedCorrectMissingSource, received ? 0 : 2);
  }
  assert.doesNotMatch(JSON.stringify(result), /answer|private|Individual|Recogido|[a-f0-9]{64}/);
  assert.deepEqual(await diagnose({ rows: structuredClone(rows) }), result);
  assert.deepEqual(await diagnose({ rows, read: mock }), result);
});

test('public checks reject altered identities, extra fields and inconsistent status or grades', async () => {
  const { rows } = await diagnose({ read: mock });
  for (const change of [{ agent: 'claude' }, { source: 'received' }, { status: 'exit' }, { answer: 'private' },
    { kind: 'incomplete' }, { kind: 'correct' }, { kind: 'unknown' }]) {
    await assert.rejects(diagnose({ rows: [{ ...rows[0], ...change }, ...rows.slice(1)] }), /[Cc]lassification/);
  }
  await assert.rejects(diagnose({ rows: rows.slice(1) }));
  // Public evidence alone cannot tell two types of failed delivery apart.
  rows[0].kind = 'other';
  await diagnose({ rows });
  await assert.rejects(diagnose({ rows, read: mock }), /do not match/);
});

test('local regrading rejects mismatched trials and suppresses private JSON errors', async () => {
  for (const change of [{ id: 'other' }, { status: 'exit' }, { answer: 'M' }, { answer: '' },
    { calls: [] }, { tools: [{ source: true, received: true }] }]) {
    await assert.rejects(diagnose({ read(study, block) {
      const result = mock(study, block);
      Object.assign(result.trials.find(t => t.id === 'suite-classification-04'), change);
      return result;
    } }), /does not match the published trial/);
  }
  await assert.rejects(diagnose({ read() { throw new SyntaxError('private example'); } }),
    { message: 'Cannot read the original workbench records.' });
});
