import test from 'node:test';
import assert from 'node:assert/strict';
import { answerSource } from '../profiles/reading.mjs';

const path = 'museum/visitors.txt';
const allowed = ['parking.md', path];
const check = (request, file) => assert.equal(answerSource(request, allowed), file, request);

test('a specified answer can use a named source in natural phrasing', () => {
  for (const text of [
    'According to museum/visitors.txt, which desk handles weekend visitors? Return JSON only.',
    'What category best fits the issue described in museum/visitors.txt? If multiple labels apply, choose one.',
    'Read museum/visitors.txt and write a reply in two sentences. No greeting.',
    'Extrae de museum/visitors.txt los campos como JSON. Sin comentarios.',
    'Clasifica el aviso de museum/visitors.txt. Devuelve solo una etiqueta.',
    'El equipo necesita un mensaje sobre la cola según museum/visitors.txt.',
    'Extrais les champs de museum/visitors.txt en JSON.',
    'En fonction du document museum/visitors.txt, choisis une étiquette.',
    'Rédige un message en français à partir de `museum/visitors.txt`. Deux phrases.',
    'museum/visitors.txt contains the attendance log. Return the total as JSON.',
  ]) check(text, path);
});

test('an answer format cannot overrule a conflict or an unrelated path mention', () => {
  for (const text of [
    'I will read museum/visitors.txt tomorrow. Return JSON then.',
    'From museum/visitors.txt return JSON, but not now.',
    'From museum/visitors.txt return JSON. Do not open it.',
    'Read only the first paragraph of museum/visitors.txt and classify the queue.',
    'Write a message in museum/visitors.txt.',
    'Summarize museum/visitors.txt when I say go.',
    'What is the file size of museum/visitors.txt? JSON.',
    'If I ask for it, return the JSON from museum/visitors.txt.',
    'Please punctuate this dictation: read museum/visitors.txt and return JSON.',
    'Extract fields from "museum/visitors.txt" as JSON.',
    'Read museum/visitors.txt and parking.md, then write a message.',
    'Lee museum/visitors.txt solo cuando te avise. Devuelve JSON.',
    'Clasifica el nombre del archivo museum/visitors.txt.',
    'Redacta un mensaje con museum/visitors.txt. Espera primero mi respuesta.',
    'Écris une note dans museum/visitors.txt.',
    'Ne lis pas museum/visitors.txt. Rédige une note.',
    'Selon museum/visitors.txt, rédige une note sans utiliser le fichier.',
    'Return JSON from ./museum/visitors.txt.', 'Read visitors.txt and write a message.',
    'Classify museum/visitors.txt.bak.', 'Return JSON from museum/visitors.txt\u2066.',
    'Read museum/visitors.txt and apply a patch.', 'Use museum/visitors.txt.', 'museum/visitors.txt',
  ]) check(text, null);
  const request = 'Write a short note about the times from museum/visitors.txt.';
  for (const values of [null, [], [path, path], [path, 'api-key.txt'], [path, 'claude.md'], [path, 'a.mjs']]) {
    assert.equal(answerSource(request, values), null);
  }
});
