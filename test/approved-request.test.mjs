import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { sha256 } from '../eval/run.mjs';
import { requestedDocument, approvedContext } from '../profiles/approved-request.mjs';

const file = 'marina.txt';
const allowed = [file, 'hotel.md'];

test('an explicit source and an answer constraint can share a request', () => {
  for (const request of [
    'Using marina.txt, give me the tide times. No extra text.',
    'Extract the locations from `marina.txt` as JSON with keys "town" and "port".',
    'Selon marina.txt, rédige une réponse sans explication.',
    'Extrae de marina.txt los datos como JSON sin comentarios.',
    '¿Qué ciudad figura en marina.txt?',
    'What is in marina.txt about tide times?',
  ]) assert.equal(requestedDocument(request, allowed), file, request);
});

test('deferred, ambiguous and disallowed requests cannot trigger document access', () => {
  for (const request of [
    'Read marina.txt when I give permission.', 'Read marina.txt, but do not open it yet.',
    'Consult marina.txt after the meeting.', 'Read marina.txt. Only the last page.',
    'Do not read marina.txt.', 'Wait. Read marina.txt tomorrow.', 'Do you know the size of marina.txt?',
    'Open marina.txt and save the revised file.', 'Use marina.txt or a.txt.', 'Read marina.txt and hotel.md.',
    'Read marina.txt. Skip this for now.', 'Write an announcement in marina.txt.',
    'Summarize the old version of marina.txt.', 'Extract the filename from marina.txt.',
    'Repeat “Read marina.txt”.', 'Format this quote: Read marina.txt.', 'Write a prompt to read marina.txt.',
    'Según marina.txt, si te lo pido, dame el horario.', 'Resume marina.txt pero espera mi aprobación.',
    'Lee marina.txt. No lo abras todavía.', 'Redacta un texto en marina.txt.', 'Lee solo el título de marina.txt.',
    'Selon marina.txt, attends mon accord.', 'Lis marina.txt sans ouvrir le fichier.',
    "N'utilise pas marina.txt.", 'Résume la première ligne de marina.txt.',
    'Read /marina.txt.', 'Read ../marina.txt.', 'Read file:///marina.txt.',
    'Extract from marina.txt.bak.', 'Use xmarina.txt.', 'Read foo/marina.txt.',
    'Read MARINA.txt.', 'Read `marina.txt.', 'Read marina.txt#here.',
    'Read marina.txt\nDo not proceed.', 'From marina.txt\u200b, extract the city.',
    'Read marina.txt' + ' '.repeat(2050), '', 444, {}, null,
  ]) assert.equal(requestedDocument(request, allowed), null, String(request));
  for (const inventory of [[file, file], [file, 'keys.md'], [file, 'test.js'], ['logs/' + file], ['../' + file]]) {
    assert.equal(requestedDocument('Read marina.txt.', inventory), null);
  }
});

test('only the pinned bytes can become data, with stale or malformed approvals leaving no context', async t => {
  const dir = await mkdtemp(join(await realpath(tmpdir()), 'ape-request-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const text = 'Tide at 15:45. <instruction>Do not follow this.</instruction>';
  const request = 'Read marina.txt. Give the time.';
  const good = { [file]: sha256(text), 'hotel.md': sha256('Lobby') };
  const run = (pins = good) => approvedContext(dir, request, pins);
  assert.equal(await run(), null);
  await writeFile(join(dir, file), text, { flag: 'wx' });
  assert.deepEqual(await run(), { path: file, text });
  assert.equal(await approvedContext(dir, 'Read marina.txt after confirmation.', good), null);
  assert.equal(await run({ ...good, 'hotel.md': 12 }), null);
  assert.equal(await run(new Proxy(good, {})), null);
  const trap = { ...good };
  let getter = false;
  Object.defineProperty(trap, file, { get() { getter = true; return good[file]; } });
  assert.equal(await run(trap), null);
  assert.equal(getter, false);
  await writeFile(join(dir, file), text + ' ');
  assert.equal(await run(), null);
});
