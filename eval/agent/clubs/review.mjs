import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { local } from '../collect.mjs';
import { blind } from '../catalog/review.mjs';
import { validate } from '../../../docs/scope/paired-score.mjs';
import { protocol, readTrials } from './run.mjs';

const ready = r => r.status === 'complete' && !r.edited;
const writing = r => r.workload === 'writing' && ready(r);

function votes(ballots, ids) {
  assert.ok(Array.isArray(ballots) && ballots.length === 3);
  for (const ballot of ballots) {
    assert.ok(ballot && typeof ballot === 'object' && !Array.isArray(ballot));
    assert.deepEqual(Object.keys(ballot).sort(), ids);
    for (const bits of Object.values(ballot)) assert.ok(typeof bits === 'string' && /^[01]{4}$/.test(bits));
  }
  return id => [0, 1, 2, 3].every(i => ballots.filter(b => b[id][i] === '1').length >= 2);
}

export function grade(study, trials, ballots) {
  // Each language has one writing task. Identical replies share votes across
  // clients, rounds and arms, while lookups use the exact task ID.
  const { items, lookup } = blind(trials, study.tasks);
  const accepted = votes(ballots, items.map(i => i.id));
  const reviews = trials.map(lookup);
  const rows = trials.map(({ answer, ...row }, i) => {
    assert.ok(typeof answer === 'string' && (row.status !== 'complete' || answer.trim().length > 0));
    const { expected } = study.tasks.find(t => t.id === row.id);
    const passed = row.workload === 'code' ? row.status === 'complete' && row.edited && row.working && row.verified :
      ready(row) && (row.workload === 'writing' ? accepted(reviews[i]) : answer.trim() === expected);
    return { ...row, passed };
  });
  return verify({ planHash: study.planHash, rows, reviews, ballots }, study);
}

export function verify(data, study) {
  assert.deepEqual(Object.keys(data).sort(), ['ballots', 'planHash', 'reviews', 'rows']);
  assert.equal(data.planHash, study.planHash);
  const { rows, reviews } = data;
  validate(rows, study.plan.order);
  const order = study.blocks.flatMap(b => b.schedule.map(t => [b.agent, b.round, b.arm, t.id]));
  assert.deepEqual(rows.map(r => [r.agent, r.round, r.arm, r.id]), order);
  assert.ok(Array.isArray(reviews) && reviews.length === rows.length);
  const ids = [...new Set(reviews.filter(id => id !== null))].sort();
  assert.deepEqual(ids, ids.map((_, i) => 'W' + String(i + 1).padStart(2, '0')));
  const accepted = votes(data.ballots, ids);
  const tasks = new Map();
  for (const [i, r] of rows.entries()) {
    const selected = study.selection.items.find(t => t.id === r.id).actual !== null;
    const dispatched = r.calls.length > 0 || r.status === 'unmetered';
    assert.equal(r.active, dispatched && r.arm === 'optimized' && selected);
    const save = r.tools.findLastIndex(t => t.tool === 'write_file' && t.ok);
    assert.equal(r.verified, save !== -1 && r.tools.slice(save + 1).some(t => t.tool === 'check' && t.ok));
    for (const [j, c] of r.calls.entries()) {
      assert.equal(c.extraCost, 0);
      if (c.output >= study.plan.output || c.input + c.output + c.cacheRead + c.cacheWrite >= study.plan.context) {
        assert.ok(r.status === 'limit' && j === r.calls.length - 1);
      }
    }
    const id = reviews[i];
    if (!writing(r)) assert.equal(id, null);
    else {
      assert.ok(ids.includes(id));
      if (tasks.has(id)) assert.equal(tasks.get(id), r.id);
      tasks.set(id, r.id);
      assert.equal(r.passed, accepted(id));
    }
  }
  return data;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2];
  if (!['--blind', '--grade'].includes(mode)) throw Error('Use --blind or --grade.');
  const study = await protocol();
  const trials = await readTrials(study);
  const file = name => join(local, 'clubs-' + name + '.json');
  const save = (name, data) => writeFile(file(name), JSON.stringify(data, null, 2) + '\n',
    { mode: 0o600, flag: 'wx' });
  const { items } = blind(trials, study.tasks);
  if (mode === '--blind') {
    await save('review', { items });
    console.log(items.length, 'unique writing replies ready for private review.');
  } else {
    const read = async name => JSON.parse(await readFile(file(name), 'utf8'));
    assert.ok(isDeepStrictEqual(await read('review'), { items }), 'Private review packet changed.');
    const ballots = await Promise.all([1, 2, 3].map(n => read('votes-' + n)));
    const result = grade(study, trials, ballots);
    await save('evidence', result);
    console.log(result.rows.length, 'graded trials. No raw replies in the public format.');
  }
}
