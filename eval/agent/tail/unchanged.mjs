// Retrospective diagnostic only. The private transcripts are required to
// recreate these flags. The original attempts, grades and prices are fixed.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import comparison from '../../../docs/tail/unchanged.js';
import * as current from './run.mjs';
import * as previous from '../validated/run.mjs';

const trials = { validated: previous, tail: current };
const identity = row => [row.agent, row.arm, row.repeat, row.id].join('/');

export async function replay() {
  const reports = [];
  for (const [name, api] of Object.entries(trials)) {
    const { study, data } = await api.published();
    const hits = [];
    for (const b of study.blocks) {
      for (const trial of await api.readBlock(study, b)) {
        const row = data.rows.find(r => identity(r) === identity(trial));
        assert.ok(row && row.calls.length === 1 && trial.calls.length === 1);
        const item = study.items.find(t => t.id === trial.id);
        const [call] = trial.calls;
        for (const key of ['input', 'output', 'cacheRead', 'cacheWrite', 'extraCost']) {
          assert.equal(row.calls[0][key], call[key]);
        }
        if (comparison.unchangedNotice(item.request, call.delivered)) hits.push(identity(row));
      }
    }
    reports.push({ name, hash: study.hash, hits });
  }
  return reports;
}

export async function summarize(reports) {
  assert.equal(reports.length, 2);
  const result = [];
  for (const [i, [name, api]] of Object.entries(trials).entries()) {
    const { study, data } = await api.published();
    const record = reports[i];
    assert.deepEqual(Object.keys(record).sort(), ['hash', 'hits', 'name']);
    assert.equal(record.name, name);
    assert.equal(record.hash, study.hash);
    assert.ok(Array.isArray(record.hits));
    const hits = new Set(record.hits);
    assert.equal(hits.size, record.hits.length);
    assert.equal(data.rows.filter(r => hits.has(identity(r))).length, hits.size);
    for (const agent of ['codex', 'claude']) for (const arm of ['baseline', 'optimized']) {
      const rows = data.rows.filter(r => r.agent === agent && r.arm === arm);
      const code = rows.filter(r => r.id.startsWith('code-'));
      const flagged = code.filter(r => hits.has(identity(r)));
      result.push({ name, agent, arm, trials: rows.length, repairs: code.length,
        failed: code.filter(r => !r.success).length, flagged: flagged.length,
        correctFlagged: flagged.filter(r => r.success).length,
        other: rows.filter(r => hits.has(identity(r))).length - flagged.length });
    }
  }
  return result;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const mode = process.argv[2];
  const data = mode === 'record' ? await replay() : JSON.parse(await current.source('unchanged.json'));
  const result = await summarize(data);
  if (mode === 'record') {
    await writeFile(new URL('unchanged.json', import.meta.url), JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
  } else if (mode === 'replay') assert.deepEqual(await replay(), data);
  else assert.equal(mode, 'verify');
  console.table(result);
}
