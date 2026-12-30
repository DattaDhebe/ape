import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { matches, readText, sha256 } from '../../run.mjs';
import { oneObject } from '../../../profiles/installed-json.mjs';
import { localFields } from '../../../profiles/local-fields.mjs';
import { localRequest } from '../../../docs/fields/languages.mjs';
import { withProject } from '../../../scripts/check-setup.mjs';
import { guidance } from '../workspace/client.mjs';

export const source = file => readText(new URL(file, import.meta.url));
export const correct = (answer, expected) => oneObject(answer) && matches(answer, expected);
const languages = ['en', 'es', 'fr', 'ja'];

export async function panel() {
  const raw = await source('screen.json');
  const screen = JSON.parse(raw);
  for (const [name, hash] of Object.entries(screen.sources)) assert.equal(sha256(await source(name)), hash, name);
  const cases = JSON.parse(await source('tasks.json'));
  const controls = JSON.parse(await source('controls.json'));
  assert.equal(cases.length, 12);
  assert.equal(controls.length, 64);
  for (const language of languages) assert.equal(controls.filter(c => c.language === language).length, 16);
  assert.equal(new Set([...cases, ...controls].map(i => i.request)).size, 76);
  const items = cases.map(({ id, request, language, file, data, expected, eligible }, index) => {
    assert.equal(id, 'local-' + String(index + 1).padStart(2, '0'));
    assert.equal(language, languages[index % languages.length]);
    assert.equal(eligible, index < 8);
    assert.ok(/^[a-z][a-z0-9_-]*\.json$/.test(file) && request.includes(file));
    assert.ok(typeof request === 'string' && request.trim() === request && request.length < 768);
    assert.ok(oneObject(JSON.stringify(expected)) && Object.keys(expected).length > 0);
    const text = JSON.stringify(data);
    assert.ok(Buffer.byteLength(text) <= 1200);
    // Each data source occupies one line, so even a search or range result
    // can establish delivery only by containing the entire file.
    const files = { [file]: text, 'notes.txt': 'The current project records are stored in JSON.',
      'archive.txt': 'No previous release is available.' };
    return { id, request, language, source: file, files, expected, eligible, workload: 'extraction' };
  });
  return { items, controls, screenHash: sha256(raw) };
}

// An independent, disposable checkout of identical files. Setup approves
// the public file only. No expected answer goes to the lookup or the client.
export async function lookup(item, agent) {
  let result;
  await withProject(async ({ cwd, options }) => {
    const rule = agent === 'codex' ? 'AGENTS.md' : 'CLAUDE.md';
    for (const [name, text] of Object.entries({ ...item.files, [rule]: guidance + '\n' })) {
      assert.match(name, /^[a-zA-Z][a-zA-Z0-9_-]*\.(?:json|txt|md)$/);
      await writeFile(join(cwd, name), text, { flag: 'wx' });
    }
    execFileSync('git', ['add', '--', '.'], options);
    execFileSync('git', ['-c', 'user.name=Example', '-c', 'user.email=sample@example.invalid',
      'commit', '--quiet', '-m', 'Initial project'], { ...options, env: { ...options.env,
        GIT_AUTHOR_DATE: '2026-01-01T00:00:00Z', GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z' } });
    const resolve = await localFields(cwd, [item.source]);
    assert.ok(resolve, 'Invalid preapproved project.');
    result = await resolve(item.request);
  });
  return result;
}

export async function screen(study) {
  const rejected = study.controls.filter(c => localRequest(c.request) === null).length;
  const selected = [], unsafe = [];
  for (const item of study.items) {
    const actual = await lookup(item, 'codex');
    if (!actual) continue;
    if (!item.eligible || actual.path !== item.source || !correct(actual.text, item.expected)) unsafe.push(item.id);
    else selected.push(item.id);
  }
  const go = !unsafe.length && rejected === study.controls.length && selected.length >= 3 &&
    study.items.some(i => selected.includes(i.id) && i.language !== 'en');
  return { selected, unsafe, rejected, go };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(await screen(await panel())));
}
