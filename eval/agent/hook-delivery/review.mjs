import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { local } from '../collect.mjs';
import { blind } from '../catalog/review.mjs';
import { categories } from '../checked/diagnose.mjs';
import { screen } from '../row-hook/run.mjs';
import { validate } from '../../../docs/row-hook/score.mjs';

const failures = new Set([...categories, 'timeout', 'http', 'transport']);
const ready = r => r.status === 'complete' && !r.edited;
const writing = r => r.workload === 'writing' && ready(r);

// Both views reuse exactly the same baseline and Claude Code records.
// Keep the three distinct arms and failure categories in the public evidence.
export function view(rows, adapter = false) {
  const excluded = adapter ? 'optimized' : 'adapter';
  const result = rows.filter(r => r.agent !== 'codex' || r.arm !== excluded)
    .map(({ failure, ...r }) => r.arm === 'adapter' ? { ...r, arm: 'optimized' } : r);
  validate(result);
  return result;
}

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
  // There is one frozen writing request per language. Blind all arms at once
  // so identical replies share a vote even when a reply occurs only in one view.
  const { items, lookup } = blind(trials, study.tasks);
  const accepted = votes(ballots, items.map(i => i.id));
  const reviews = trials.map(lookup);
  const rows = trials.map(({ answer, ...row }, i) => {
    assert.ok(typeof answer === 'string' && (row.status !== 'complete' || answer.trim().length > 0));
    const { expected } = study.tasks.find(t => t.id === row.id);
    const passed = row.workload === 'code' ? row.status === 'complete' && row.working && row.verified :
      ready(row) && (row.workload === 'writing' ? accepted(reviews[i]) : answer === expected);
    return { ...row, passed };
  });
  return verify({ planHash: study.planHash, rows, reviews, ballots }, study);
}

export function verify(data, study) {
  assert.deepEqual(Object.keys(data).sort(), ['ballots', 'planHash', 'reviews', 'rows']);
  assert.equal(data.planHash, study.planHash);
  const { rows, reviews } = data;
  assert.ok(Array.isArray(rows) && rows.length === 180);
  const order = study.blocks.flatMap(b => b.schedule.map(t => [b.agent, b.round, b.arm, t.id]));
  assert.deepEqual(rows.map(r => [r.agent, r.round, r.arm, r.id]), order);
  // Each projection checks the closed trial schema, tool history, grades,
  // completeness and opening matches against the same baseline.
  view(rows);
  view(rows, true);
  const { selected, controls, wrong } = screen(study);
  assert.ok(selected.length > 0 && !controls.length && !wrong.length);
  assert.ok(Array.isArray(reviews) && reviews.length === rows.length);
  const ids = [...new Set(reviews.filter(id => id !== null))].sort();
  assert.deepEqual(ids, ids.map((_, i) => 'W' + String(i + 1).padStart(2, '0')));
  const accepted = votes(data.ballots, ids);
  const tasks = new Map();
  for (const [i, r] of rows.entries()) {
    assert.ok(r.status === 'unmetered' ? failures.has(r.failure) : r.failure === null);
    assert.equal(r.active, r.arm !== 'baseline' && selected.includes(r.id));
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
  const { protocol, readTrials } = await import('./run.mjs');
  const study = await protocol();
  const trials = await readTrials(study);
  const file = name => join(local, 'hook-delivery-' + name + '.json');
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
