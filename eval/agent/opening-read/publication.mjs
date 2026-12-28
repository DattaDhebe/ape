// Use the frozen graders and panel on the original private blocks plus
// the separately recorded continuation. No mutation of either private file.
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { readText } from '../../run.mjs';
import { local } from '../collect.mjs';
import { blind } from '../report.mjs';
import { reviewPanel } from '../prefix/report.mjs';
import { protocol, source } from './run.mjs';
import { record } from './report.mjs';
import { readTrialBlock } from './recovery.mjs';
import { summarize } from './summary.mjs';
const forms = [1, 2, 3].map(n => join(local, 'opening-read-review-' + n + '.local.json'));

function format({ blocks, reviews }) {
  const rows = blocks.map(({ trials, ...header }) => {
    const lines = trials.map(t => JSON.stringify(t)).join(',\n      ');
    return JSON.stringify(header).slice(0, -1) + ',"trials":[\n      ' + lines + '\n    ]}';
  });
  return '{\n  "blocks": [\n    ' + rows.join(',\n    ') + '\n  ],\n  "reviews": ' +
    JSON.stringify(reviews) + '\n}\n';
}

async function main(action) {
  if (!['blind', 'record', 'replay'].includes(action)) throw Error('Use blind, record or replay.');
  const study = await protocol();
  const runs = await Promise.all(study.blocks.map(b => readTrialBlock(study, b)));
  const original = blind(study.items, runs.map(({ trials }) => ({
    trials: trials.filter(t => t.status !== 'unmetered'),
  })));
  if (action === 'blind') {
    for (const path of forms) {
      await writeFile(path, JSON.stringify(original, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    }
    console.log(original.length, 'distinct writing responses ready for independent reviews.');
    return;
  }
  const votes = await Promise.all(forms.map(async f => JSON.parse(await readText(f))));
  const data = await record(study, runs, reviewPanel(original, votes));
  const results = summarize(study, data);
  if (results.release || results.qualifies.codex || results.qualifies.claude) {
    throw Error('The paused study cannot authorize a release.');
  }
  if (action === 'replay') {
    if (!same(JSON.parse(await source('evidence.json')), data)) throw new Error('Replay mismatch.');
    console.log('All anonymous observations reproduced.');
    return;
  }
  const text = format(data);
  if (!same(JSON.parse(text), data)) throw new Error('Lossy evidence serialization.');
  await writeFile(new URL('evidence.json', import.meta.url), text, { flag: 'wx' });
  console.log('Recorded', data.blocks.length, 'blocks.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await main(process.argv[2]); } catch (error) {
    if (error instanceof SyntaxError) throw new Error('Invalid JSON in first read results or reviews.');
    throw error;
  }
}
