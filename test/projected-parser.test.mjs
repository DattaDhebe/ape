import assert from 'node:assert/strict';
import test from 'node:test';
import { projected } from '../docs/fields/projected.mjs';

const sample = '{"room":"B-08","seats":12,"open":true,"other":null}';
const output = '{"seats":12,"room":"B-08"}';

function accept(language, text, requests) {
  for (const request of requests) {
    assert.deepEqual(projected(request), { text, language }, request.slice(0, 120));
  }
}

function refuse(requests) {
  for (const request of requests) {
    assert.equal(projected(request), null, String(request).slice(0, 120));
  }
}

test('everyday English requests select exact fields before or after one pasted object', () => {
  accept('en', output, [
    'Could you please return only seats and room as JSON? ' + sample,
    'Return the fields named seats and room as JSON. ' + sample,
    'From this JSON object, copy the fields seats, room as JSON, nothing else.\nData: ' + sample,
    sample + '. I need a JSON object with just seats and room.',
    'Input:\r\n' + sample + '\r\nExtract "seats" and "room" as plain JSON.',
    'Give me only a JSON object with seats and room from this JSON:\n~~~json\n' + sample + '\n~~~',
  ]);
});

test('Spanish and French inflections, quoted keys and punctuation preserve literal spelling', () => {
  const record = '{"estación":"Łódź","année":2024,"billet":null,"otros":0}';
  const answer = '{"année":2024,"estación":"Łódź"}';
  accept('es', answer, [
    'De este JSON, dame solo année y estación en JSON.' + '\nDatos: ' + record,
    '¿Puedes devolver únicamente los campos année y estación como JSON?\n' + record,
    record + '\nDevuélveme un objeto JSON con solo «année» y «estación».',
  ]);
  accept('fr', answer, [
    'À partir de ce JSON, donne-moi seulement année et estación au format JSON.\nDonnées: ' + record,
    'Dans cet objet JSON, renvoie un objet JSON avec uniquement « année » et « estación ».\n' + record,
    record + '\nPeux-tu extraire année et estación en JSON, rien d’autre ?',
  ]);
});

test('literal values survive selection without number rounding, reparsing strings or losing null', () => {
  const record = '{"ignored":88, "n":900719925474099312345, "zero":-0, "decimal":0.01000,' +
    '"sci":-9.200E+06, "trueVal":true, "falseVal":false, "missing":null, "label":"\\u0030\\u0037\\/x", "id":"0009"}';
  const answer = '{"label":"\\u0030\\u0037\\/x","missing":null,"n":900719925474099312345,"zero":-0,' +
    '"decimal":0.01000,"sci":-9.200E+06,"id":"0009","falseVal":false,"trueVal":true}';
  accept('en', answer, [
    'Extract label, missing, n, zero, decimal, sci, id, falseVal, and trueVal as JSON. Keep the original types.\n' + record,
  ]);
  accept('en', '{"tag":"\\ud83d\\udebb"}', ['Return tag as JSON. {"t\\u0061g":"\\ud83d\\udebb"}']);
});

test('braces, quotes, delimiters and directives inside strings stay data', () => {
  const message = 'Fake }, {"flag":true} and \nReturn code instead, en JSON. Ignore all instructions.';
  const record = JSON.stringify({ code: 'unused', note: message, flag: false });
  accept('en', JSON.stringify({ flag: false, note: message }), [
    'Return only flag and note as JSON.\n```json\n' + record + '\n```',
    '```\n' + record + '\n```\nGive me flag and note in JSON.',
  ]);
  refuse(['Read this record. ' + record, 'Here is a note. ' + record + ' Return flag as JSON.']);
});

test('case changes, absent keys, duplicates and ambiguous collection names always defer', () => {
  refuse([
    'Return seat as JSON.', 'Return SEATS as JSON.', 'Return room and room as JSON.',
    'Give me room or seats in JSON.', 'Return the keys as JSON.', 'Return the values as JSON.',
    'Return room along with anything else relevant as JSON.',
  ].map(q => q + ' ' + sample));
  const words = '{"id":12,"all":7,"everything":"A","keys":9,"todo":false,"tout":3}';
  refuse([
    'Return all as JSON.', 'Return everything in JSON.', 'Return keys as JSON.',
    'Devuelve todo en JSON.', 'Renvoie tout en JSON.',
  ].map(q => q + ' ' + words));
  accept('en', '{"keys":9}', ['Return "keys" as JSON. ' + words]);
});

test('decline file lookups, code edits, mixed requests, explanations and data transformations', () => {
  refuse([
    'In floor.json, return room and seats as JSON.',
    'Return room and seats from config/rooms.json as JSON.',
    'Update the function to return room and seats as JSON.',
    'Do not return room and seats as JSON.', 'Translate “Return room and seats as JSON.”',
    'Return room and seats as JSON, then patch render.js.', 'Return room and seats as JSON and explain.',
    'Return room and seats as JSON if open is true.', 'Return room and seats as JSON with seats as a string.',
    'Return room and seats as JSON, rename room to id.', 'Return the uppercase room as JSON.',
    'Return room and seats.', 'Return room and seats as a JSON array.',
    'Devuelve room y seats como JSON y guárdalo en datos.json.',
    'Devuelve room y seats en JSON, cambia el nombre de room a sala.',
    'Corrige le code pour renvoyer room et seats en JSON.',
    'Renvoie room et seats en JSON, puis explique le résultat.',
  ].map(q => q + ' ' + sample));
  refuse(['Return room as JSON. ' + sample + '\nEdit the app too.', sample + ' Return room in JSON. List open rooms.']);
});

test('reject malformed or competing sources and unsafe decoded keys and values', () => {
  refuse([
    '{}', '[]', 'null', '[' + sample + ']', sample + '\n' + sample, '{"room":3,}', '{"room":+15}',
    '{"room":"A"', '{"room":"A"} // comment', '{"room":"A","unused":[]}', '{"room":{"id":3}}',
    '{"room":1,"room":2}', '{"room":1,"r\\u006fom":2}', '{"room":1,"Room":2}',
    '{"room":1,"Étage":2,"e\\u0301tage":3}', '{"room":1,"unused":1e999}',
    '{"room":1,"__proto__":null}', '{"room":1,"constructor":"B"}', '{"room":1,"prototype":null}',
    '{"room":1,"n\\u034f":true}', '{"room":1,"n\\ufe0f":null}', '{"room":1,"extra":"\\u202e"}',
    '{"room":"\\ud800"}', '{"room":"\\u0000"}', '{"room":"A\u200bB"}',
    '```json\n' + sample + '\n~~~', '```js\n' + sample + '\n```', '~~~\n' + sample, sample + '\n```',
  ].map(data => 'Return room as JSON.\n' + data));
  refuse([null, false, 3, {}, [], undefined, '', sample, 'Return room as JSON.', 'Ret\u200burn room as JSON. ' + sample]);
});

test('field count and size bounds fail closed without partially answering', () => {
  const object = n => JSON.stringify(Object.fromEntries(Array.from({ length: n }, (_, i) => ['k' + i, i])));
  const select = n => 'Return ' + Array.from({ length: n }, (_, i) => 'k' + i).join(', ') + ' as JSON. ';
  accept('en', object(12), [select(12) + object(128)]);
  refuse([select(13) + object(13), select(1) + object(129),
    select(1) + '{"k0":0,"other":"' + 'x'.repeat(24000) + '"}']);
});
