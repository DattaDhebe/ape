import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readText } from '../../run.mjs';
import { local } from '../collect.mjs';
import { blind } from '../report.mjs';
import { reviewPanel } from '../prefix/report.mjs';
import { record, verify } from '../grounded/report.mjs';
import { languages, protocol, readBlock, source } from './run.mjs';

const location = name => join(local, 'languages-' + name + '.json');
const read = async name => JSON.parse(await readText(location(name)));
const save = (name, body) => writeFile(location(name), body, { flag: 'wx', mode: 0o600 });

export async function published() {
  const all = JSON.parse(await source('evidence.json'));
  assert.deepEqual(Object.keys(all), languages);
  for (const locale of languages) verify(await protocol(locale), all[locale]);
  return all;
}

export function pack(data) {
  const lines = Object.entries(data).map(([language, { blocks, reviews }]) => {
    const rows = blocks.map(({ trials, ...header }) => {
      const events = trials.map(t => JSON.stringify(t)).join(',\n      ');
      return JSON.stringify(header).slice(0, -1) + ',"trials":[\n      ' + events + '\n    ]}';
    });
    return '  "' + language + '":{"blocks":[\n    ' + rows.join(',\n    ') +
      '\n  ],"reviews":' + JSON.stringify(reviews) + '}';
  });
  const text = '{\n' + lines.join(',\n') + '\n}\n';
  assert.deepEqual(JSON.parse(text), data);
  return text;
}

async function processEvidence(action) {
  if (action === 'verify') {
    const all = await published();
    console.log(Object.keys(all).length, 'languages verified against their source hashes and recorded grades.');
    return;
  }
  if (!['panel', 'export', 'replay'].includes(action)) throw Error('Use verify, panel, export or replay.');
  const entries = [];
  const panel = [];
  for (const locale of languages) {
    const study = await protocol(locale);
    const runs = await Promise.all(study.blocks.map(b => readBlock(study, b)));
    const original = blind(study.items, runs.map(({ trials }) => ({
      trials: trials.filter(t => t.status !== 'unmetered'),
    })));
    const ids = original.map(({ request, answer, rubric }) => {
      const id = 'R' + (panel.length + 1);
      panel.push({ id, request, answer, rubric });
      return id;
    });
    entries.push({ locale, study, runs, original, ids });
  }
  if (action === 'panel') {
    await save('panel', JSON.stringify(panel, null, 2) + '\n');
    console.log(panel.length, 'anonymous writing assignments prepared.');
    return;
  }
  if (JSON.stringify(await read('panel')) !== JSON.stringify(panel)) throw Error('Anonymous assignments differ.');
  const votes = await Promise.all([1, 2, 3].map(n => read('votes-' + n)));
  for (const v of votes) assert.deepEqual(Object.keys(v).sort(), panel.map(p => p.id).sort());
  const data = {};
  for (const { locale, study, runs, original, ids } of entries) {
    const forms = votes.map(v => original.map((row, i) => ({ ...row, checks: v[ids[i]] })));
    data[locale] = await record(study, runs, reviewPanel(original, forms));
    verify(study, data[locale]);
  }
  if (action === 'replay') assert.deepEqual(data, await published());
  else await save('evidence', pack(data));
  console.log('Verified all three languages and both clients.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await processEvidence(process.argv[2] ?? 'verify');
}
