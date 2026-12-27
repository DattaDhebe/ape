import assert from 'node:assert/strict';
import { writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { local } from '../collect.mjs';
import { blind } from '../report.mjs';
import { reviewPanel } from '../prefix/report.mjs';
import { record, verify } from '../grounded/report.mjs';
import { languages, protocol, readBlock, source } from './run.mjs';
import { pack } from './evidence.mjs';

// A comparison needs all three blocks. Include only the complete groups,
// keeping the original order, fixtures, prices, delivery checks and plan hash.
export async function available(locale) {
  const study = await protocol(locale);
  const repeats = locale === 'es' ? 2 : 1;
  const blocks = study.blocks.filter(b => b.repeat <= repeats &&
    (locale !== 'hi' || b.agent === 'codex'));
  assert.equal(blocks.length, { es: 12, hi: 3, ja: 6 }[locale]);
  return { ...study, blocks, plan: { ...study.plan, repeats } };
}

// The original reporter always generates both clients' statistical tables.
// With only one client, request just its evidence validation and grading.
// metrics.mjs applies the frozen score function directly to each available
// workload and price. Never synthesize trials for an absent client.
export function grading(study) {
  return new Set(study.blocks.map(b => b.agent)).size === 2 ? study :
    { ...study, plan: { ...study.plan, workloads: [] } };
}

export async function published() {
  const data = JSON.parse(await source('evidence.json'));
  assert.deepEqual(Object.keys(data), languages);
  for (const locale of languages) verify(grading(await available(locale)), data[locale]);
  return data;
}

const file = name => join(local, 'languages-' + name + '.json');
const read = async name => JSON.parse(await readFile(file(name), 'utf8'));
const save = (name, body) => writeFile(file(name), body, { flag: 'wx', mode: 0o600 });

async function main(action) {
  if (action === 'verify') {
    const data = await published();
    console.log(Object.values(data).reduce((n, d) => n + d.blocks.length / 3, 0), 'matched groups verified.');
    return;
  }
  if (!['panel', 'export', 'replay'].includes(action)) throw Error('Use verify, panel, export or replay.');
  const entries = [], panel = [];
  for (const locale of languages) {
    const study = await available(locale);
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
  assert.ok(JSON.stringify(await read('panel')) === JSON.stringify(panel), 'Anonymous assignments differ.');
  const votes = await Promise.all([1, 2, 3].map(n => read('votes-' + n)));
  for (const v of votes) assert.deepEqual(Object.keys(v).sort(), panel.map(p => p.id).sort());
  const data = {};
  for (const { locale, study, runs, original, ids } of entries) {
    const forms = votes.map(v => original.map((row, i) => ({ ...row, checks: v[ids[i]] })));
    data[locale] = await record(grading(study), runs, reviewPanel(original, forms));
    verify(grading(study), data[locale]);
  }
  if (action === 'replay') assert.deepEqual(data, await published());
  else await save('evidence', pack(data));
  console.log('Verified the completed groups and writing panel.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.argv[2] ?? 'verify');
}
