import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { installedJSON, oneObject } from '../../../profiles/installed-json.mjs';
import { readText } from '../../run.mjs';
import { local } from '../collect.mjs';
import { blind, assess } from '../report.mjs';
import { reviewPanel } from '../prefix/report.mjs';
import { readTask } from './run.mjs';
import { protocol, source } from './protocol.mjs';
import { verify, units } from './verify.mjs';

const json = data => JSON.stringify(data, null, 2) + '\n';
const privateFile = name => join(local, 'installed', name + '.local.json');
const create = { flag: 'wx', mode: 0o600 };

async function observations(study) {
  const blocks = [];
  for (const b of study.blocks) {
    const trials = [];
    for (const task of b.schedule) {
      const calls = await readTask(study, b, task);
      trials.push({ task, calls, id: task.id, answer: calls[0].answer });
    }
    blocks.push({ agent: b.agent, repeat: b.repeat, trials });
  }
  return { blocks, form: blind(study.items, blocks) };
}

async function record(blocks, panel) {
  const records = [];
  for (const { agent, repeat, trials } of blocks) {
    const rows = [];
    for (const { task, calls, id, answer } of trials) {
      const row = { id, calls: [] };
      if (task.workload === 'writing') row.review = panel.findIndex(p => p.request === task.request && p.answer === answer);
      const exact = async text => (task.workload !== 'extraction' || oneObject(text)) &&
        (await assess(task, text, panel)).success;
      for (const call of calls) {
        const body = installedJSON(task.request, call.answer);
        const changed = call.answer !== body;
        const raw = await exact(call.answer);
        row.calls.push({
          ...Object.fromEntries(units.map(k => [k, call[k]])),
          object: task.workload === 'extraction' && oneObject(call.answer), changed, raw,
          delivered: changed ? await exact(body) : raw,
        });
      }
      rows.push(row);
    }
    records.push({ agent, repeat, trials: rows });
  }
  return records;
}

export async function published() {
  return verify(await protocol(), JSON.parse(await source('results.json')));
}

async function main(action) {
  const study = await protocol();
  if (action === 'verify') return console.log(json(await published()));
  if (!['blind', 'record', 'replay'].includes(action)) throw new Error('Use blind, record, replay or verify.');
  const { blocks, form } = await observations(study);
  const paths = [1, 2, 3].map(i => privateFile('review-' + i));
  if (action === 'blind') {
    for (const p of paths) await writeFile(p, json(form), create);
    console.log(form.length, 'unique responses for independent review.');
    return;
  }
  const panel = reviewPanel(form, await Promise.all(paths.map(async p => JSON.parse(await readText(p)))));
  const data = { planSha256: study.planSha256, blocks: await record(blocks, panel), reviews: panel.map(t => t.votes) };
  const report = verify(study, data);
  if (action === 'replay') {
    if (!same(data, JSON.parse(await source('results.json')))) throw new Error('Different observations.');
    console.log('Private replay matches the public results.');
  } else await writeFile(new URL('results.json', import.meta.url), json(data), create);
  console.log('Launcher decisions', report.enabled, report.selection);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2]);
