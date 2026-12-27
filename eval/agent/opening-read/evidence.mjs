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
const forms = [1, 2, 3].map(n => join(local, 'opening-read-review-' + n + '.local.json'));

export async function published() {
  return verify(await protocol(), JSON.parse(await source('evidence.json')));
}

function format({ blocks, reviews }) {
  const rows = blocks.map(({ trials, ...header }) => {
    const lines = trials.map(t => JSON.stringify(t)).join(',\n      ');
    return JSON.stringify(header).slice(0, -1) + ',"trials":[\n      ' + lines + '\n    ]}';
  });
  return '{\n  "blocks": [\n    ' + rows.join(',\n    ') + '\n  ],\n  "reviews": ' +
    JSON.stringify(reviews) + '\n}\n';
}

async function main(action) {
  if (action === 'verify') {
    const study = await published();
    console.log("Screen", (await protocol()).screen, "Release", study.release);
    const percent = n => n === null ? 'undefined' : (100 * n).toFixed(1) + '%';
    for (const [name, { results, qualifies }] of Object.entries({
      'Original to guide with first read': study, 'Original to guide': study.guide, 'Guide to guide with first read': study.change,
    })) {
      console.log(name);
      for (const [agent, workloads] of Object.entries(results.observed)) {
        console.log(agent, 'all workloads qualified', qualifies[agent]);
        for (const [key, row] of Object.entries(workloads)) {
          const { baseline: a, optimized: b } = row;
          const full = results.cold[agent][key];
          console.log(key, 'first passes', a.first, b.first, 'of', a.attempts,
            'metered calls', a.calls, b.calls, 'unknown usage', a.unknownCalls, b.unknownCalls,
            'source consultations', a.consulted, b.consulted, 'savings', percent(row.savings), 'full input', percent(full.savings),
            row.inconclusive || full.inconclusive ? 'inconclusive' :
              row.meetsTarget && full.meetsTarget ? 'meets local threshold' : 'target missed');
          if (key === 'code') console.log('  working repairs', a.executable, b.executable,
            'verified after save', a.after, b.after,
            'explicit reads', a.reads, b.reads);
        }
      }
    }
    return;
  }
  if (!['blind', 'record', 'replicate', 'replay'].includes(action)) throw new Error('Use blind, record, replicate, replay or verify.');
  const study = await protocol();
  const runs = await Promise.all(study.blocks.map(b => readBlock(study, b)));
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
  const reports = verify(study, data);
  if (action === 'replay') {
    if (!same(JSON.parse(await source('evidence.json')), data)) throw new Error('Replay mismatch.');
    console.log('All anonymous observations reproduced.');
    return;
  }
  if (action === 'replicate') {
    await writeFile(join(local, 'opening-read-replication.local.json'), JSON.stringify({ data, reports }) + '\n',
      { flag: 'wx', mode: 0o600 });
    console.log('Stored replication privately. All workloads qualified', reports.qualifies);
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
