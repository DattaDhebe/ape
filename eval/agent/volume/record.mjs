// Restore the two checked header fields needed to validate clipped reports.
// The frozen reader verifies client, arm, order, charges and plan, then returns
// only { trials }. Never infer client identity from answers or test contents.
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { readText } from '../../run.mjs';
import { local } from '../collect.mjs';
import { blind } from '../report.mjs';
import { reviewPanel } from '../prefix/report.mjs';
import { protocol, readBlock, source } from './run.mjs';
import { record, verify } from './report.mjs';

export function labeled(study, blocks) {
  if (blocks.length !== study.blocks.length) throw new Error('Missing block.');
  return study.blocks.map(({ agent, arm, schedule }, i) => {
    const block = blocks[i];
    if (!same(Object.keys(block), ['trials']) ||
        !same(block.trials.map(t => t.id), schedule.map(t => t.id))) throw new Error('Unexpected trial block.');
    return { agent, arm, trials: block.trials };
  });
}

async function run(action) {
  if (!['record', 'replay', 'replicate'].includes(action)) throw new Error('Use record, replay or replicate.');
  const study = await protocol();
  const blocks = await Promise.all(study.blocks.map(block => readBlock(study, block)));
  const runs = labeled(study, blocks);
  const form = blind(study.items, runs.map(({ trials }) => ({
    trials: trials.filter(t => t.status !== 'unmetered'),
  })));
  const forms = await Promise.all([1, 2, 3].map(async n =>
    JSON.parse(await readText(join(local, 'volume-review-' + n + '.local.json')))));
  const evidence = await record(study, runs, reviewPanel(form, forms));
  const { qualifies } = verify(study, evidence);
  if (action === 'replay') {
    if (!same(evidence, JSON.parse(await source('evidence.json')))) throw new Error('Different results.');
    return console.log('All regraded observations match the anonymous ledger.');
  }
  const path = action === 'record' ? new URL('evidence.json', import.meta.url)
    : join(local, 'volume-replication.local.json');
  const text = JSON.stringify(evidence, null, 2) + '\n';
  if (!same(evidence, JSON.parse(text))) throw new Error('Lossy evidence serialization.');
  await writeFile(path, text, { flag: 'wx', mode: 0o600 });
  console.log('All workloads qualified', qualifies);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await run(process.argv[2]); } catch (error) {
    if (error instanceof SyntaxError) throw new Error('Invalid ledger or review form.');
    throw error;
  }
}
