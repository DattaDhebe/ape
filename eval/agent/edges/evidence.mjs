import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { local } from '../collect.mjs';
import { trialData, collect, compact } from '../boundary/evidence.mjs';
import { suggest } from './screen.mjs';
import { protocol, readBlock, source } from './run.mjs';
import { verify, auditTrial, moduleText } from './report.mjs';

const privatePath = name => join(local, 'edges-' + name + '.json');
const read = async name => JSON.parse(await readFile(privatePath(name), 'utf8'));
const create = { flag: 'wx', mode: 0o600 };


async function evaluate(study) {
  const inputs = new Map();
  let block = 0;
  const load = (study, b) => readBlock(study, b, inputs, !!(block++ % 2));
  async function project(item, t) {
    const data = await trialData(item, t);
    if (t.edge) {
      const [at, probes, hinted, adopted] = t.edge;
      const { candidate, hint, probes: actual } = await suggest(item.files[item.file], item.publicTests);
      assert.equal(probes, actual);
      assert.equal(hinted, at <= t.calls.length && !!hint);
      assert.equal(adopted, hinted && t.answer === candidate);
      if (t.status !== 'unmetered') {
        const original = t.tools.find(tool => tool.target && tool.ok && tool.tool === 'read_file');
        assert.ok(original && original.at < at);
      }
    }
    return { ...data, edge: t.edge };
  }
  return collect(study, { load, project, audit: auditTrial });
}

export async function published() {
  const study = await protocol();
  const data = JSON.parse(await source('evidence.json'));
  const results = verify(study, data);
  assert.equal(await source('../../../docs/reporter/edges-data.js'), moduleText(results));
  return { study, data, results };
}

function summarize(results) {
  for (const row of results.filter(r => !r.repeat)) {
    const { baseline: a, optimized: b } = row;
    const saved = key => !a[key] || !b[key] || !a.passes || !b.passes ? 'undefined' :
      (100 * (1 - b[key] * a.passes / (a[key] * b.passes))).toFixed(1) + '%';
    console.log(row.agent, row.group, a.passes, 'to', b.passes, 'of', b.attempts, 'lost', row.lost,
      'calls', a.calls, b.calls, 'automatic runs', b.automatic, 'discounted', saved('cost'), 'full', saved('full'),
      results.filter(t => t.agent === row.agent && t.group === row.group).every(t => t.threshold)
        ? 'local thresholds met' : 'not established');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const action = process.argv[2] ?? 'verify';
  if (action === 'verify') summarize((await published()).results);
  else if (['panel', 'export', 'replay'].includes(action)) {
    const study = await protocol();
    const { panel, data } = await evaluate(study);
    if (action === 'panel') {
      await writeFile(privatePath('panel'), JSON.stringify(panel, null, 2) + '\n', create);
      console.log(panel.length, 'anonymous assignments in the ignored trials folder.');
    } else {
      assert.deepEqual(await read('panel'), panel);
      const votes = await Promise.all([1, 2, 3].map(n => read('votes-' + n)));
      for (const v of votes) assert.deepEqual(Object.keys(v).sort(), panel.map(row => row.id).sort());
      for (const g of data.grades) g.votes = votes.map(v => v[g.id]);
      const results = verify(study, data);
      if (action === 'replay') assert.deepEqual(data, (await published()).data);
      else {
        await writeFile(privatePath('evidence'), compact(data), create);
        await writeFile(join(local, 'edges-data.js'), moduleText(results), create);
      }
      summarize(results);
    }
  } else throw Error('Use verify, panel, export or replay.');
}
