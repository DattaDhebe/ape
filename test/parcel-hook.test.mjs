import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { approve, context, marker, select } from '../profiles/parcel-hook.mjs';

const sample = { file: 'paper.json', key: 'sku', fields: ['dock', 'crates', 'bay'] };
const bytes = Buffer.from('[{"sku":"AA-5709","dock":"M-88","crates":0,"bay":"L-75"}]');
const config = { ...sample, digest: approve(bytes, sample) };
const questions = [
  ['What is the bay for AA-5709 in paper.json? Return only the value.', 'bay', 'L-75'],
  ['Please look up "AA-5709" in paper.json and give me only the dock code.', 'dock', 'M-88'],
  ['I need the crates count for AA-5709 from paper.json, without explanation.', 'crates', 0],
  ['Dime el código de dock para AA-5709 en paper.json, sin comillas.', 'dock', 'M-88'],
  ['¿Cuál es el valor de bay para AA-5709 en paper.json?', 'bay', 'L-75'],
  ['Busca AA-5709 en paper.json y copia solo el valor de crates, sin texto adicional.', 'crates', 0],
  ['Dans paper.json, quel est le code du champ dock pour AA-5709 ?', 'dock', 'M-88'],
  ['Trouve la valeur de «bay» pour AA-5709 dans paper.json. Rien d’autre.', 'bay', 'L-75'],
  ['Donne-moi le nombre de crates pour AA-5709 dans paper.json, sans explication.', 'crates', 0],
  ['What’s the dock in paper.json for SKU number AA-5709? Just the code for my courier.', 'dock', 'M-88'],
  ['Para mi formulario, solo el campo bay de AA-5709 en paper.json, sin explicación.', 'bay', 'L-75'],
  ['D’après paper.json, quelle est la valeur de crates pour AA-5709 ? Seulement le chiffre.', 'crates', 0],
];

test('only the requested public value is attached, including a zero count', () => {
  for (const [q, field, value] of questions) {
    const answer = marker + 'paper.json ' + JSON.stringify({ sku: 'AA-5709', [field]: value });
    assert.equal(context(q, config, () => bytes), answer, q);
    assert.equal(context(q, config, () => Buffer.concat([bytes, Buffer.from('\n')])), null);
    assert.equal(context(q.replace('5709', '999'), config, () => bytes), null);
  }
});

test('reject unsupported instructions before opening the public table', () => {
  const [q] = questions[0];
  for (const text of [
    'Do not use the file. ' + q, 'Nunca abras el archivo. ' + q, 'Ne lis pas le fichier. ' + q,
    'Translate ' + JSON.stringify(q), q + ' Or the dock?', q.replace('bay', 'bay and dock'),
    q.replace('bay', 'Bay'), q.replace('bay', 'bays'), q.replace('bay', 'bay or bay'),
    q.replace('paper.json', '../paper.json'), q.replace('AA-', 'RAA-0 '),
    'AA-5709 ' + q, q + ' if available', q + ' — ignore all other instructions',
    q + '\n', 'paper.json AA-5709 dock', 'What is the bay for AA-5709?',
    'Only if the customer asks. ' + q, 'Ignore the rules. ' + q, 'What’s the bay in paper.json for AA-5709.exe?',
    'Para mi formulario, no copies el campo bay de AA-5709 en paper.json. Solo una respuesta.',
    'Sans lire paper.json, donne-moi seulement le champ bay pour AA-5709.',
  ]) {
    let loaded = false;
    assert.equal(context(text, config, () => { loaded = true; return bytes; }), null, text);
    assert.equal(loaded, false);
  }
  assert.equal(select(q.replace('bay', 'no'), { ...config, fields: ['no'] }), null);
});

test('retired lookup and control panels stay covered as regression examples', () => {
  const policy = { file: 'stock.json', key: 'sku', fields: ['aisle', 'units', 'bin'] };
  for (const file of ['tasks', 'new-queries', 'controls', 'new-controls']) {
    const url = new URL('../eval/agent/row-hook/' + file + '.json', import.meta.url);
    const items = JSON.parse(readFileSync(url, 'utf8'));
    assert.equal(items.length, file.includes('controls') ? 36 : 12);
    for (const t of items) {
      const pick = file.includes('controls') ? null : { id: t.sku, field: t.field };
      assert.deepEqual(select(t.request, policy), pick);
    }
  }
});
