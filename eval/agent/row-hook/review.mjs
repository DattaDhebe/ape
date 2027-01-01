import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { local } from '../collect.mjs';
import { blind } from '../catalog/review.mjs';
import { validate } from '../../../docs/row-hook/score.mjs';
import { protocol, readTrials, screen } from './run.mjs';

const name = id => 'W' + String(id + 1).padStart(2, '0');
const ready = r => r.status === 'complete' && !r.edited;
const writing = r => r.workload === 'writing' && ready(r);

function votes(records, ids) {
  assert.ok(Array.isArray(records) && records.length === 3);
  for (const record of records) {
    assert.deepEqual(Object.keys(record).sort(), ids);
    for (const value of Object.values(record)) assert.ok(typeof value === 'string' && /^[01]{4}$/.test(value));
  }
  return id => [0, 1, 2, 3].every(i => records.filter(record => record[id][i] === '1').length >= 2);
}

export function grade(study, trials, ballots) {
  const { items, lookup } = blind(trials, study.tasks);
  const accepted = votes(ballots, items.map(i => i.id));
  const reviews = trials.map(lookup);
  const rows = trials.map(({ answer, ...row }, i) => {
    const { expected } = study.tasks.find(t => t.id === row.id);
    const passed = row.workload === 'code' ? row.status === 'complete' && row.working && row.verified :
      ready(row) && (row.workload === 'writing' ? accepted(reviews[i]) : answer === expected);
    return { ...row, passed };
  });
  const evidence = { planHash: study.planHash, rows, reviews, ballots };
  verify(evidence, study);
  return evidence;
}

// Public evidence has a closed schema. Never spread the private answer,
// session, path, input hash or free-form reviewer comments into a report.
export function verify(data, study) {
  assert.deepEqual(Object.keys(data).sort(), ['ballots', 'planHash', 'reviews', 'rows']);
  assert.equal(data.planHash, study.planHash);
  validate(data.rows);
  const { selected, controls, wrong } = screen(study);
  assert.ok(selected.length > 0 && !controls.length && !wrong.length);
  const order = study.blocks.flatMap(b => b.schedule.map(t => [b.agent, b.round, b.arm, t.id]));
  assert.deepEqual(data.rows.map(t => [t.agent, t.round, t.arm, t.id]), order);
  for (const t of data.rows) {
    assert.equal(t.active, t.arm === 'optimized' && selected.includes(t.id));
    for (const c of t.calls) {
      assert.equal(c.extraCost, 0);
      if (c.output >= study.plan.output || c.input + c.output + c.cacheRead + c.cacheWrite >= study.plan.context) {
        assert.ok(t.status === 'limit' && t.calls.at(-1) === c);
      }
    }
  }
  assert.ok(Array.isArray(data.reviews) && data.reviews.length === data.rows.length);
  const ids = [...new Set(data.reviews.filter(id => id !== null))].sort();
  assert.deepEqual(ids, ids.map((_, i) => name(i)));
  const accepted = votes(data.ballots, ids);
  const languages = new Map();
  for (const [i, row] of data.rows.entries()) {
    const id = data.reviews[i];
    if (!writing(row)) assert.equal(id, null);
    else {
      assert.ok(ids.includes(id));
      if (languages.has(id)) assert.equal(row.language, languages.get(id));
      languages.set(id, row.language);
      assert.equal(row.passed, accepted(id));
    }
  }
  return data;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = await protocol();
  const trials = await readTrials(study);
  const save = (file, data) => writeFile(join(local, file), JSON.stringify(data, null, 2) + '\n',
    { mode: 0o600, flag: 'wx' });
  const { items } = blind(trials, study.tasks);
  const packet = { items };
  if (process.argv[2] === '--blind') {
    await save('row-hook-review.json', packet);
    console.log(items.length, 'unique writing replies ready for private review.');
  } else if (process.argv[2] === '--grade') {
    const read = async name => JSON.parse(await readFile(join(local, 'row-hook-' + name + '.json'), 'utf8'));
    assert.deepEqual(await read('review'), packet);
    const ballots = await Promise.all([1, 2, 3].map(n => read('votes-' + n)));
    const result = grade(study, trials, ballots);
    await save('row-hook-evidence.json', result);
    console.log(result.rows.length, 'graded trials. No raw replies in the public format.');
  } else throw Error('Use --blind or --grade.');
}
