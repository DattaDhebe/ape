import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { focusGuide } from '../profiles/reference-focus.mjs';

const intro = '# Shipping\nKeep every public interface stable.\n\n';
const first = '## MOSAIC-72 refund policy\nUse the original rate.\n### Exception\nHonor discounts.\n\n';
const shared = '## Required\nKeep local orders private.\n~~~\n## This is a code sample\n~~~\n';
const second = '## Economy (DUNE-9)\nDépart le 12 août.\n# Shared glossary\nÉté means summer.\n';
const third = '## FLEET-000001: legacy\nStatus was pending.  ';
const source = intro + first + shared + second + third;
const references = [
  { key: 'FLEET-000001', number: 4 },
  { key: 'MOSAIC-72', number: 1 },
  { key: 'DUNE-9', number: 3 },
];
const approve = (guide, refs = references) => ({
  sha256: createHash('sha256').update(guide).digest('hex'), references: refs,
});
const approval = approve(source);
const request = 'Fix the refund calculation in solve.js for MOSAIC-72 and run the tests.';

test('local selection preserves global rules, the exact requested section and all unapproved text', () => {
  const removed = second.slice(0, second.indexOf('# Shared glossary'));
  const expected = source.replace(removed, '').replace(third, '');
  for (const text of [request, '¿Cuál es el importe para MOSAIC-72?', 'Rédige un avis pour MOSAIC-72.']) {
    assert.equal(focusGuide(source, text, approval), expected);
  }
  assert.equal(focusGuide(source, 'Extract the date for DUNE-9 as JSON.', approval),
    intro + shared + second);
  assert.equal(focusGuide(source, 'Clasifica el caso FLEET-000001.', approval),
    source.replace(first, '').replace(removed, ''));
  assert.equal(focusGuide(source, 'D’après le dossier DUNE-9, quel est le jour de départ ?',
    approve(source, references.slice(1))), intro + shared + second + third);
});

test('line endings, BOM, whitespace and missing final newline survive selection', () => {
  const guide = '\uFEFF' + (first + shared + third).replaceAll('\n', '\r\n');
  const refs = [{ key: 'MOSAIC-72', number: 1 }, { key: 'FLEET-000001', number: 3 }];
  const owner = approve(guide, refs);
  assert.equal(focusGuide(guide, 'Which status applies to FLEET-000001?', owner),
    '\uFEFF' + (shared + third).replaceAll('\n', '\r\n'));
  assert.equal(focusGuide(guide, request, owner), '\uFEFF' + (first + shared).replaceAll('\n', '\r\n'));
  for (const changed of [guide.replaceAll('\r\n', '\n'), guide.slice(1), guide + ' ']) {
    assert.equal(focusGuide(changed, request, owner), changed);
  }
});

test('no selection for quoted, hypothetical, restricted, uncertain or competing requests', () => {
  for (const text of [
    null, undefined, 12, {}, '', 'MOSAIC-72', 'What is the deadline?', 'Fix ROOT-5.',
    'Fix mosaic-72.', 'Fix mOSAIC-72.', 'Fix XMOSAIC-72.', 'Fix MOSAIC-72a.',
    'Fix MOSAIC-72.txt', 'Fix MOSAIC-72_1.', 'Fix #MOSAIC-72.', 'Fix MOSAIC-72-1.',
    'What is MOSAIC-72? Also classify MOSAIC-72.', 'Write about MOSAIC-72 and DUNE-9.',
    'Fix MOSAIC-72 or X-2.', 'Use MOSAIC-72 and unknown-9.', 'Fix MOSAIC-72 or dune - 9.',
    'Fix MOSAIC-72 using the Dune notes.', 'Use the complete handbook to classify MOSAIC-72.',
    'The user says fix MOSAIC-72.', 'Suppose I wanted to fix MOSAIC-72.',
    'Translate the request Fix MOSAIC-72.', 'Review this log: Fix MOSAIC-72.',
    'Fix "MOSAIC-72"', "Fix 'MOSAIC-72'", 'Use « MOSAIC-72 »', 'Fix \x60MOSAIC-72\x60.',
    'Do not use MOSAIC-72.', 'Don’t fix MOSAIC-72.', 'Use MOSAIC-72 only if approved.',
    'Compare all references with MOSAIC-72.', 'Draft a comparison with every case for MOSAIC-72.',
    '¿Qué dice MOSAIC-72 frente a los otros proyectos?', 'No corrijas MOSAIC-72.',
    'Quel est le total pour MOSAIC-72 et les autres ?', 'N’utilise pas MOSAIC-72.',
    'Fix MOSAIC-72 after reading the entire handbook.', 'Fix MOSAIC-72.\nWait until tomorrow.',
    'Fix MOSAIC-72.\u202e', 'Fix MOSAIC-72.' + ' '.repeat(2048),
  ]) assert.equal(focusGuide(source, text, approval), source, String(text));
});

test('overlapping identifiers stay separate and other records in the same project keep their exact IDs', () => {
  const text = '## BILL-8\nOne.\n## BILL-81\nTwo.\n## BILL-821\nThree.';
  const owner = approve(text, [{ number: 1, key: 'BILL-8' }, { number: 2, key: 'BILL-81' }]);
  assert.equal(focusGuide(text, 'Return the amount for BILL-8.', owner), '## BILL-8\nOne.\n## BILL-821\nThree.');
  assert.equal(focusGuide(text, 'Return the amount for BILL-821.', owner), text);
});

test('a cross-reference, stale approval or ambiguous heading retains the full guide', () => {
  for (const guide of [
    source.replace('Honor discounts.', 'Follow DUNE-9.'), 'See mosaic-72.\n' + source,
    source + '\n# Reference\nCheck DUNE–9.', source.replace('legacy', 'FLEET-000001'),
    source.replace('refund policy', 'and BOGUS-77'), source.replace('DUNE-9', 'DUNE-8'),
    source.replace('DUNE-9', 'dune-9'), source.replace('DUNE-9', 'DUNE-9a'),
    source + '\n## Unclosed\n~~~', source + '\n@import', source + '\n## Required\nMore.',
    source + 'a'.repeat(32768), source + '\u200b', source + '\ud800',
  ]) assert.equal(focusGuide(guide, request, approve(guide)), guide);
  assert.equal(focusGuide(source, request, approve(source + ' ')), source);
});

test('approval is limited to plain, dense, distinct JSON records and never executes getters', () => {
  let touched = false;
  const getter = () => { touched = true; return references[0]; };
  const accessors = Object.defineProperty([...references], '0', { get: getter });
  for (const refs of [
    null, {}, new Array(3), references.slice(1, 2), [...references, references[0]],
    [{ number: 3, key: 'MOSAIC-72' }, references[2]], [null, references[2]],
    [{ number: '1', key: 'MOSAIC-72' }, references[2]], [{ ...references[1], other: 4 }, references[2]],
    Object.assign([...references], { x: 1 }), [Object.create(references[0]), references[1]],
    accessors, new Proxy(references, { ownKeys: getter }), [new Proxy(references[0], { get: getter }), references[1]],
  ]) assert.equal(focusGuide(source, request, approve(source, refs)), source);
  for (const owner of [null, [], undefined, { ...approval, extra: true }, new Proxy(approval, { get: getter }),
    Object.defineProperty({ ...approval }, 'references', { get: getter })]) {
    assert.equal(focusGuide(source, request, owner), source);
  }
  assert.equal(touched, false);
});
