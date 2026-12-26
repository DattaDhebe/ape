import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { local } from '../collect.mjs';
import { compact, collect as collectManual, trialData } from '../boundary/evidence.mjs';
import { source } from './run.mjs';
import { readResumed } from './recovery.mjs';
import { protocol, screen } from './trial.mjs';
import { inspection, verify, moduleText, savings } from './report.mjs';

const privatePath = name => join(local, 'fields-' + name + '.json');
const read = async name => JSON.parse(await readFile(privatePath(name), 'utf8'));
const create = { flag: 'wx', mode: 0o600 };

export async function collect(study, routed) {
  return collectManual(study, {
    load: async (s, b) => ({ trials: await readResumed(s, b, routed) }),
    project(item, t) {
      if (t.status === 'interrupted') {
        const charges = t.calls.map(c => [c.input, c.cacheRead, c.cacheWrite, c.output]);
        return { id: item.id, status: 'interrupted', charges };
      }
      if (t.status !== 'local') return trialData(item, t);
      assert.deepEqual(t, { id: item.id, status: 'local', ...routed.get(item.id) });
      return { id: item.id, status: 'local', charges: [] };
    },
    audit: inspection(routed),
  });
}

export async function published() {
  const study = await protocol();
  const routed = await screen(study);
  const data = JSON.parse(await source('evidence.json'));
  assert.equal(data.blocks.flatMap(b => b.rows).filter(r => r.status === 'interrupted').length, 1);
  const results = verify(study, data, routed);
  assert.equal(await source('../../../docs/fields/results.mjs'), moduleText(results));
  return { study, data, results, routed };
}

function summarize(results) {
  for (const row of results.filter(r => !r.repeat)) {
    const { baseline: a, optimized: b } = row;
    const saved = key => savings(row, key) === null ? 'undefined' : (100 * savings(row, key)).toFixed(1) + '%';
    console.log(row.agent, row.group, a.passes, 'to', b.passes, 'of', b.attempts, 'lost', row.lost,
      'calls', a.calls, b.calls, 'local', b.local, 'discounted', saved('cost'), 'full', saved('full'),
      results.filter(t => t.agent === row.agent && t.group === row.group).every(t => t.threshold)
        ? 'local thresholds met' : 'not established');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const action = process.argv[2] ?? 'verify';
  if (action === 'verify') summarize((await published()).results);
  else if (['panel', 'export', 'replay'].includes(action)) {
    const study = await protocol();
    const routed = await screen(study);
    const { panel, data } = await collect(study, routed);
    if (action === 'panel') {
      await writeFile(privatePath('panel'), JSON.stringify(panel, null, 2) + '\n', create);
      console.log(panel.length, 'anonymous assignments in the ignored trials folder.');
    } else {
      assert.deepEqual(await read('panel'), panel);
      const votes = await Promise.all([1, 2, 3].map(n => read('votes-' + n)));
      for (const v of votes) assert.deepEqual(Object.keys(v).sort(), panel.map(row => row.id).sort());
      for (const g of data.grades) g.votes = votes.map(v => v[g.id]);
      const results = verify(study, data, routed);
      if (action === 'replay') assert.deepEqual(data, (await published()).data);
      else {
        await writeFile(privatePath('evidence'), compact(data), create);
        await writeFile(join(local, 'fields-results.mjs'), moduleText(results), create);
      }
      summarize(results);
    }
  } else throw Error('Use verify, panel, export or replay.');
}
