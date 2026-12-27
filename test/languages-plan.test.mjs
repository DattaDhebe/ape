import assert from 'node:assert/strict';
import test from 'node:test';
import { languages, protocol, source } from '../eval/agent/languages/run.mjs';
import { sha256 } from '../eval/run.mjs';
import { gradeCode } from '../eval/agent/code-grade.mjs';

test('the translation study holds files, graders and permissions fixed across languages', async () => {
  assert.equal(sha256(await source('plan.json')), '054492de8bc9f414c90a438c44b20996b72e0d8e9fa7e96c0af73adbd6ae31e2');
  const guides = JSON.parse(await source('../../../profiles/languages.json'));
  const studies = await Promise.all(languages.map(protocol));
  assert.deepEqual(languages, ['es', 'hi', 'ja']);
  assert.equal(new Set(studies.map(s => s.planSha256)).size, 3);
  const scripts = { es: /[áéíóúñ¿]/iu, hi: /\p{Script=Devanagari}/u, ja: /\p{Script=Hiragana}/u };
  const shared = study => study.items.map(({ request, ...rest }) => rest);
  for (const study of studies) {
    assert.deepEqual(shared(study), shared(studies[0]));
    assert.match(guides[study.locale], scripts[study.locale]);
    assert.match(study.items.map(t => t.request).join(' '), scripts[study.locale]);
    const names = b => b.schedule.map(t => t.id);
    assert.equal(study.blocks.length, 12);
    assert.equal(new Set(names(study.blocks[0])).size, 8);
    for (const b of study.blocks) {
      assert.deepEqual(names(b), b.repeat === 1 ? names(study.blocks[0]) : names(study.blocks[0]).toReversed());
    }
    for (const agent of ['codex', 'claude']) {
      const order = repeat => study.blocks.filter(b => b.repeat === repeat && b.agent === agent).map(b => b.arm);
      assert.deepEqual(order(1).sort(), ['baseline', 'counts', 'optimized']);
      assert.deepEqual(order(1), order(2).toReversed());
    }
  }
  await assert.rejects(protocol('../other'));
});

test('both repairs have one visible failure, regression coverage and a verified reference solution', async () => {
  const { items } = await protocol('es');
  for (const item of items.filter(t => t.file)) {
    const initial = item.files[item.file];
    const suite = [...item.publicTests, ...item.tests];
    assert.equal(suite.length, 10);
    assert.equal(new Set(suite.map(t => JSON.stringify(t.input))).size, 10);
    assert.equal(await gradeCode(initial, [item.publicTests[0]]), false);
    assert.equal(await gradeCode(initial, [item.publicTests[1]]), true);
    assert.equal(await gradeCode(initial, item.tests), false);
    assert.equal(await gradeCode(item.reference, suite), true);
  }
});
