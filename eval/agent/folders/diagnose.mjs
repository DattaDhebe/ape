// Post-run diagnosis only. No reply changes during collection or grading.
// Each boolean below is about the existing single-fence filter on a known
// JSON workload. It is not evidence of automatic request recognition.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { jsonObject } from '../../../profiles/json-object.mjs';
import { exactAnswer } from './content.mjs';
import { protocol, readBlock, source } from './run.mjs';
import { verify } from './evidence.mjs';

export function inspect(item, answer) {
  assert.equal(item.workload, 'extraction');
  const unwrapped = jsonObject(answer);
  return { changed: unwrapped !== answer, matches: exactAnswer(item, unwrapped) };
}

export function compare(rows, observations) {
  const cases = rows.filter(r => r.id.startsWith('extraction-') && r.status === 'complete');
  assert.equal(observations.length, cases.length);
  const groups = new Map();
  for (const [i, trial] of cases.entries()) {
    const { agent, arm, id, repeat, pass } = trial;
    const { changed, matches } = observations[i];
    assert.deepEqual(observations[i], { agent, arm, id, repeat, changed, matches });
    assert.equal(typeof matches, 'boolean');
    assert.equal(typeof changed, 'boolean');
    if (changed) assert.equal(pass, false);
    else assert.equal(matches, pass);
    const key = agent + '-' + arm;
    if (!groups.has(key)) groups.set(key, { agent, arm, complete: 0, raw: 0, changed: 0, recovered: 0, wrong: 0 });
    const totals = groups.get(key);
    totals.complete++;
    totals.raw += Number(pass);
    totals.changed += Number(changed);
    totals.recovered += Number(changed && matches);
    totals.wrong += Number(changed && !matches);
  }
  return [...groups.values()];
}

async function main(action) {
  const study = await protocol();
  const data = JSON.parse(await source('evidence.json'));
  verify(study, data);
  if (action === 'verify') return console.table(compare(data.rows, JSON.parse(await source('fences.json'))));
  if (!['record', 'replay'].includes(action)) throw new Error('Use record, replay or verify.');
  const observations = [];
  for (const block of study.blocks) {
    const { agent, arm, repeat } = block;
    const { trials } = await readBlock(study, block);
    for (const { id, status, answer } of trials) {
      if (status !== 'complete' || !id.startsWith('extraction-')) continue;
      const item = study.items.find(t => t.id === id);
      observations.push({ agent, arm, id, repeat, ...inspect(item, answer) });
    }
  }
  console.table(compare(data.rows, observations));
  if (action === 'replay') return assert.deepEqual(observations, JSON.parse(await source('fences.json')));
  const text = '[\n  ' + observations.map(o => JSON.stringify(o)).join(',\n  ') + '\n]\n';
  await writeFile(new URL('fences.json', import.meta.url), text, { flag: 'wx' });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2]);
