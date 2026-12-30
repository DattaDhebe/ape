import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { withProject } from '../scripts/check-setup.mjs';
import { localRequest, localizedFields } from '../docs/fields/languages.mjs';
import { localFields } from '../profiles/local-fields.mjs';

const data = '{"zone":"港","nom":"Té","cap":0,"paid":false}';
const rows = '[{"key":"B1","zone":"Ouest","cap":1},{"key":"A2","zone":"東","cap":8}]';
const samples = [
  'From map.json, return nom and zone as JSON.',
  'De map.json, dame nom y zone como JSON.',
  'Dans map.json, donne-moi nom et zone en JSON.',
  'map.json の nom と zone を JSON で返してください。',
];
test('local requests preserve field order and international content', () => {
  for (const q of samples) {
    assert.equal(localizedFields(q, data), '{"nom":"Té","zone":"港"}');
    assert.equal(localizedFields(q + '\r\n', data), '{"nom":"Té","zone":"港"}');
    assert.equal(localizedFields(q + ' Extra', data), null);
    assert.equal(localizedFields(q + '\n\n', data), null);
    assert.equal(localizedFields(q, '{"nom":"x","nom":"z","zone":"x"}'), null);
    assert.equal(localizedFields(q, '{"nom":"x","zone":[]}'), null);
  }
  assert.equal(localizedFields('Dame un objeto JSON con cap y paid de map.json.', data), '{"cap":0,"paid":false}');
  assert.equal(localizedFields('map.json からnom、zone、capだけをJSON形式で返して。', data),
    '{"nom":"Té","zone":"港","cap":0}');
});

test('a row selector must have exactly one typed match', () => {
  for (const q of [
    'En bus.json, devuelve zone y cap del registro con key = A2 como JSON.',
    'Depuis bus.json, donne les champs zone et cap de la ligne où key vaut A2 en JSON.',
    'bus.json から key が「A2」の行の zone と cap を JSON で表示してください。',
  ]) {
    assert.equal(localizedFields(q, rows), '{"zone":"東","cap":8}');
    assert.equal(localizedFields(q, rows.replace('B1', 'A2')), null);
    assert.equal(localizedFields(q, rows.replace('A2', 'a2')), null);
    assert.equal(localizedFields(q, rows.replace('key', 'id')), null);
  }
  const request = 'Desde bus.json, devuelve zone donde key="12" en JSON.';
  assert.equal(localizedFields(request, '[{"key":12,"zone":"n"}]'), null);
});

test('incomplete, negated, multi-file and conditional instructions defer', () => {
  for (const q of [
    'Desde map.json, no devuelvas nom y zone como JSON.',
    'Renvoie nom et zone de map.json si possible en JSON.',
    'Dans map.json, retourne tout sauf zone en JSON.',
    'Dame un JSON con zone de map.json y nom de plan.json.',
    'map.json の nom と zone を日本語にしてJSONで返して。',
    'Dans ../map.json, donne nom et zone en JSON.',
    'map.json の zone を JSON で返して。他の操作もしてください。',
    'En map.json, dame nom y nom en JSON.',
    'En map.json, dame cap y zone como tabla.',
    'Dans map.json, donne la première ligne en JSON.',
    'map.json から nom と zone を返してください。',
    'En map.json, dame nom y zone\u200b como JSON.', {}, null, ' '.repeat(769),
  ]) assert.equal(localRequest(q), null, String(q));
});

test('only the approved public snapshot can answer a request', async () => {
  await withProject(async ({ cwd }) => {
    for (const file of ['map.json', 'other.json']) await writeFile(join(cwd, file), data);
    const answer = await localFields(cwd, ['map.json']);
    assert.equal(typeof answer, 'function');
    for (const q of samples) {
      assert.equal((await answer(q)).text, '{"nom":"Té","zone":"港"}');
      assert.equal(await answer(q.replace('map.json', 'other.json')), null);
    }
    await writeFile(join(cwd, 'map.json'), data.replace('Té', '茶'));
    assert.equal(await answer(samples[3]), null);
  });
});
