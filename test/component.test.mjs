import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareGuide } from '../profiles/component.mjs';
import { sha256 } from '../eval/run.mjs';
import { fixtures, screen } from '../eval/agent/reference-focus/screen.mjs';
import { screen as revised } from '../eval/agent/component/screen.mjs';

test('preserve missed and unsafe decisions on the original development handbook', async () => {
  const input = await fixtures();
  assert.equal(input.planSha256, '96624f40908a47f2ef3711639188d3cfdc39cbdf21055157ff35f0606b8e078f');
  const before = screen(input);
  assert.equal(before.eligible, false);
  assert.deepEqual(before.coverage, { code: 2, extraction: 1, classification: 0, writing: 1 });
  assert.deepEqual(before.checks.filter(t => t.actual !== null).map(t => t.id), ['control-19', 'control-34']);
  const dev = revised(input);
  assert.equal(dev.wrong, 0);
  assert.equal(dev.unwanted, 0);
  assert.ok(Object.values(dev.coverage).every(n => n >= 2));
});

const rules = '# Project\r\nKeep all labels intact.\r\n\r\n';
const a = '## DELTA-72 orders\r\nAllow 10 days except on holidays.\r\n\r\n';
const required = '## Reporting\r\nSend no private identifiers.\r\n\r\n';
const b = '## WEST-1 returns\r\nNo refunds on Sundays.';
const guide = rules + a + required + b;
const approved = source => ({ sha256: sha256(source),
  references: [{ key: 'DELTA-72', number: 1 }, { key: 'WEST-1', number: 3 }] });
const request = 'Write a reply explaining the DELTA-72 deadline.';

test('one setup can serve independent tasks without leaking the last choice into an ambiguous turn', () => {
  const approval = approved(guide);
  const focus = prepareGuide(guide, approval);
  approval.references[1].number = 2;
  assert.equal(focus(request), rules + a + required);
  assert.equal(focus('Please check this.'), guide);
  assert.equal(focus('Devuelve un objeto JSON para WEST-1.'), rules + required + b);
  assert.equal(focus('Rédige un message pour DELTA-72.'), rules + a + required);
  assert.equal(focus('Fix the WEST-1 function in tax.js.'), rules + required + b);
  assert.equal(focus('Give one label for DELTA-72.'), rules + a + required);
  for (const text of ['Write a reply for WEST-1 and DELTA-72.', 'Write a note on DELTA-72 using the whole guide.',
    'Write a note for WEST-1. What about DELTA?', 'Fix DELTA-72a in tax.js.', 'Fix DELTA-72 in the log: "tax.js".',
    'Comparar WEST-1 y el resto de las opciones en JSON.', 'Choisis une étiquette pour WEST-1 selon le guide.',
    'Write a reply and return JSON for DELTA-72.', 'Write a note on DELTA-72.\nOtherwise wait.', null, {}]) {
    assert.equal(focus(text), guide);
  }
});

test('a changed snapshot, cross-reference or malformed owner settings keep all rules', () => {
  const other = guide + ' See DELTA-72.';
  assert.equal(prepareGuide(other, approved(other))(request), other);
  assert.equal(prepareGuide(other, approved(guide))(request), other);
  const config = approved(guide);
  config.references[1].number = 2;
  let touched = false;
  const getter = approved(guide);
  Object.defineProperty(getter.references, '0', { get() { touched = true; } });
  for (const bad of [null, {}, config, getter, { ...approved(guide), extra: true }]) {
    assert.equal(prepareGuide(guide, bad)(request), guide);
  }
  assert.equal(touched, false);
});
