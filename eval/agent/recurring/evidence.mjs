import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { readText } from '../../run.mjs';
import { oneObject } from '../../../profiles/installed-json.mjs';
import { assess, blind } from '../report.mjs';
import { reviewPanel } from '../prefix/report.mjs';
import { directory, readBlock } from './run.mjs';
import { protocol, source, units } from './protocol.mjs';
import { verify } from './report.mjs';

const json = data => JSON.stringify(data, null, 2) + '\n';
const create = { flag: 'wx', mode: 0o600 };

// Export a fixed set of counters. Never copy arbitrary native response fields,
// answer text, directory names or even hashes of generated text into evidence.
const counters = row => ({
  status: row.status, compact: row.call.compact, ...Object.fromEntries(units.map(k => [k, row[k]])),
});

async function record(study, runs, panel) {
  const blocks = [];
  for (const [i, { warmup, trials }] of runs.entries()) {
    const { agent, repeat, arm, schedule } = study.blocks[i];
    const rows = [];
    for (const [j, row] of trials.entries()) {
      const task = schedule[j];
      const { id, answer } = row;
      const pass = row.status !== 'metered-exit' && (task.workload !== 'extraction' || oneObject(answer)) &&
        (await assess(task, answer, panel)).success;
      const grade = { id, ...counters(row), first: pass, success: pass };
      if (task.workload === 'writing') {
        grade.review = panel.findIndex(p => p.request === task.request && p.answer === answer);
      }
      rows.push(grade);
    }
    blocks.push({ agent, repeat, arm, warmup: counters(warmup), trials: rows });
  }
  return { planSha256: study.planSha256, blocks, reviews: panel.map(t => t.votes) };
}

async function main(action) {
  if (!['blind', 'record', 'replay'].includes(action)) throw new Error('Use blind, record or replay.');
  const study = await protocol();
  const runs = await Promise.all(study.blocks.map(b => readBlock(study, b)));
  const form = blind(study.items, runs);
  const paths = [1, 2, 3].map(i => join(directory, 'review-' + i + '.local.json'));
  if (action === 'blind') {
    for (const path of paths) await writeFile(path, json(form), create);
    return console.log(form.length, 'unique replies for independent review.');
  }
  const panel = reviewPanel(form, await Promise.all(paths.map(async p => JSON.parse(await readText(p)))));
  const data = await record(study, runs, panel);
  verify(study, data);
  if (action === 'replay') {
    if (!same(data, JSON.parse(await source('results.json')))) throw new Error('Replayed evidence differs.');
    return console.log('Replay matches the complete public record.');
  }
  await writeFile(new URL('results.json', import.meta.url), json(data), create);
  console.log('Verified', data.blocks.length, 'complete blocks.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2]);
