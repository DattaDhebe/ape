import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { readText } from '../../run.mjs';
import { local } from '../collect.mjs';
import { blind } from '../report.mjs';
import { reviewPanel } from '../prefix/report.mjs';
import { protocol, readBlock, source } from './run.mjs';
import { collected } from './finish.mjs';
import { record, verify } from './report.mjs';

const forms = [1, 2, 3].map(n => join(local, 'map-review-' + n + '.local.json'));
const planDigest = '2457353e820f74290dc4ca7b3157e67addf6c35134eed47a56c65b6f12fd7b43';

export async function frozen() {
  const study = await protocol();
  if (study.planSha256 !== planDigest) throw new Error('Expected the frozen map comparison.');
  return study;
}

export async function published() {
  const study = await frozen();
  const data = JSON.parse(await source('evidence.json'));
  const reports = verify(study, data);
  const repair = data.blocks[19].trials[13];
  if (repair.id !== 'map-code-03' || repair.status !== 'unmetered' || repair.problem !== 'no-final' ||
      !same(repair.calls.map(t => [t.input, t.cacheRead, t.cacheWrite, t.output]),
        [[1160, 21, 0, 24], [59, 1183, 0, 28], [55, 1269, 0, 25]])) {
    throw new Error('Missing the documented pause or one of its metered calls.');
  }
  const extraction = data.blocks[23].trials[2];
  if (extraction.id !== 'map-extraction-04' || extraction.status !== 'unmetered' ||
      extraction.problem !== 'no-final' || !same(extraction.calls.map(t =>
        [t.input, t.cacheRead, t.cacheWrite, t.output]), [[272, 5082, 0, 56], [76, 5388, 0, 67]])) {
    throw new Error('Missing the interrupted extraction or one of its metered calls.');
  }
  // Only the Codex Standard and Map + role blocks shared a single root
  // throughout repeat four. Independent replications use verify() directly.
  for (const [pair, report] of Object.entries(reports)) {
    for (const agent of ['codex', 'claude']) {
      if (agent === 'codex' && pair === 'combined') continue;
      report.qualifies[agent] = false;
      for (const band of Object.values(report.results)) {
        for (const group of Object.values(band[agent])) {
          for (const row of [group, group.byRepeat[3]]) {
            row.meetsTarget = false;
            row.inconclusive = true;
            row.splitPath = true;
            row.reasons = row.reasons.filter(t => !t.startsWith('A provider interruption') &&
              !t.startsWith('An unverified provider charge'));
            row.reasons.push('Temporary project paths changed in repeat four.');
            if (row.baseline.unknownCalls || row.optimized.unknownCalls) {
              row.reasons.push('Further usage is unknown. Recorded spend is a minimum.');
            }
          }
        }
      }
    }
  }
  return reports;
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
    console.log('Repeat four crossed project paths. One repair and one extraction have incomplete usage.');
    const percent = n => n === null ? 'undefined' : (n * 100).toFixed(1) + '%';
    for (const pair of ['map', 'combined', 'role']) {
      const { results, qualifies } = study[pair];
      console.log(pair, 'met all cost and accuracy checks', qualifies);
      for (const [agent, workloads] of Object.entries(results.observed)) {
        for (const [key, group] of Object.entries(workloads)) {
          const { baseline: a, optimized: b, savings, inconclusive } = group;
          console.log(agent, key, 'first passes', a.first, b.first, 'of', a.attempts,
            'listings', a.toolCounts.list_files, b.toolCounts.list_files,
            'missed documents', a.missedSource, b.missedSource, 'of', a.required,
            'metered calls', a.calls, b.calls, 'unverified', a.unknownCalls, b.unknownCalls,
            'savings', percent(savings), 'full input', percent(results.cold[agent][key].savings),
            inconclusive ? 'inconclusive' : '');
        }
      }
    }
    return;
  }
  if (!['blind', 'blind-supplement', 'record', 'replicate'].includes(action)) throw new Error('Use blind, record, replicate or verify.');
  const study = await frozen();
  const read = action === 'blind-supplement' || action === 'record' ? collected : readBlock;
  const runs = await Promise.all(study.blocks.map(b => read(study, b)));
  const original = blind(study.items, runs.map(({ trials }) => ({
    trials: trials.filter(t => t.status !== 'unmetered'),
  })));
  if (action === 'blind' || action === 'blind-supplement') {
    for (const path of forms) {
      await writeFile(path, JSON.stringify(original, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    }
    console.log(original.length, 'distinct writing responses ready for independent reviews.');
    return;
  }
  const votes = await Promise.all(forms.map(async f => JSON.parse(await readText(f))));
  const data = await record(study, runs, reviewPanel(original, votes));
  const reports = verify(study, data);
  if (action === 'replicate') {
    await writeFile(join(local, 'map-replication.local.json'), JSON.stringify({ data, reports }) + '\n',
      { flag: 'wx', mode: 0o600 });
    console.log('Stored replication privately. Map qualification', reports.map.qualifies);
    return;
  }
  const text = format(data);
  if (!same(JSON.parse(text), data)) throw new Error('Lossy evidence serialization.');
  await writeFile(new URL('evidence.json', import.meta.url), text, { flag: 'wx' });
  console.log('Recorded', data.blocks.length, 'blocks.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await main(process.argv[2]); } catch (error) {
    if (error instanceof SyntaxError) throw new Error('Invalid JSON in map results or reviews.');
    throw error;
  }
}
