import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { summarize } from '../../../docs/scope/contract-score.mjs';
import { blind } from '../catalog/review.mjs';
import { protocol, source } from './panel.mjs';

const columns = ['agent', 'arm', 'round', 'id', 'workload', 'language', 'matched', 'passed',
  'status', 'calls', 'kind', 'working'];
const writing = row => row.workload === 'writing' && row.status === 'complete';
const name = i => 'W' + String(i + 1).padStart(2, '0');

// Validate allowlists without putting unexpected private fields into assertion messages.
function fields(obj, keys) {
  assert.ok(obj && Object.getPrototypeOf(obj) === Object.prototype &&
    Object.keys(obj).length === keys.length && keys.every(k => Object.hasOwn(obj, k)), 'Unexpected fields.');
}

function vote(ballots, reviews) {
  const ids = new Set(reviews.filter(id => id !== null));
  const names = Array.from({ length: ids.size }, (_, i) => name(i));
  assert.ok(names.every(id => ids.has(id)), 'Invalid review IDs.');
  assert.ok(Array.isArray(ballots) && ballots.length === 3, 'Expected three reviews.');
  for (const record of ballots) {
    fields(record, names);
    for (const bits of Object.values(record)) assert.ok(typeof bits === 'string' && /^[01]{4}$/.test(bits));
  }
  return id => [0, 1, 2, 3].every(i => ballots.filter(b => b[id][i] === '1').length >= 2);
}

function checkRows(study, rows, privateRows) {
  const keys = privateRows ? [...columns, 'answer'] : columns;
  summarize(rows); // exact grid, matched controls, disjoint token and charge fields
  let index = 0;
  for (const { agent, arm, round, order } of study.blocks) for (const task of order) {
    const row = rows[index++];
    fields(row, keys);
    assert.ok(row.agent === agent && row.arm === arm && row.round === round && row.id === task.id &&
      row.language === task.language && row.workload === task.workload, 'Unexpected trial order.');
    if (privateRows) {
      assert.ok(writing(row) ? typeof row.answer === 'string' && row.answer.trim() && !row.passed :
        row.answer === '', 'Unexpected private answer or preassigned writing grade.');
    }
    if (row.status !== 'complete') {
      assert.ok(row.kind === 'failed' && !row.working && !row.passed);
    } else if (row.workload === 'code') {
      assert.ok(['plain', 'fenced', 'other'].includes(row.kind));
      assert.equal(row.passed, row.working && row.kind === 'plain');
    } else if (writing(row)) {
      assert.ok(row.kind === 'prose' && !row.working);
    } else {
      assert.ok(['exact', 'wrapped', 'other'].includes(row.kind) && !row.working);
      assert.equal(row.passed, row.kind === 'exact');
    }
  }
  assert.equal(index, rows.length);
}

export function validate(study, evidence) {
  fields(evidence, ['version', 'rows', 'reviews', 'ballots']);
  const { rows, reviews, ballots } = evidence;
  assert.ok(evidence.version === study.version, 'Study version changed.');
  checkRows(study, rows, false);
  assert.ok(Array.isArray(reviews) && reviews.length === rows.length);
  const accepted = vote(ballots, reviews);
  const owners = new Map();
  for (const [i, row] of rows.entries()) {
    const id = reviews[i];
    if (!writing(row)) {
      assert.ok(id === null);
      continue;
    }
    assert.ok(id !== null && (!owners.has(id) || owners.get(id) === row.id), 'Review does not match task.');
    owners.set(id, row.id);
    assert.equal(row.passed, accepted(id));
  }
  return evidence;
}

export function grade(study, trials, ballots) {
  checkRows(study, trials, true);
  const { lookup } = blind(trials, study.tasks);
  const reviews = trials.map(lookup);
  const accepted = vote(ballots, reviews);
  const rows = trials.map(({ answer, ...row }, i) => {
    if (writing(row)) row.passed = accepted(reviews[i]);
    return row;
  });
  return validate(study, { version: study.version, rows, reviews, ballots });
}

async function main(mode) {
  const study = await protocol();
  if (mode === '--check') {
    const data = validate(study, JSON.parse(await source('evidence.json')));
    console.log(data.rows.length, 'public trials checked.');
    return;
  }
  if (!['--blind', '--grade'].includes(mode)) throw Error('Use --blind, --grade or --check.');
  const { folder, readTrials } = await import('./run.mjs');
  const trials = await readTrials(study);
  checkRows(study, trials, true);
  const packet = { items: blind(trials, study.tasks).items };
  const save = (file, data) => writeFile(file, JSON.stringify(data, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
  if (mode === '--blind') {
    await save(join(folder, 'review.json'), packet);
    console.log(packet.items.length, 'unique replies ready for private review.');
    return;
  }
  const read = async file => JSON.parse(await readFile(join(folder, file + '.json'), 'utf8'));
  assert.ok(isDeepStrictEqual(await read('review'), packet), 'Private review packet changed.');
  const ballots = await Promise.all([1, 2, 3].map(i => read('votes-' + i)));
  const data = grade(study, trials, ballots);
  await save(new URL('evidence.json', import.meta.url), data);
  console.log(data.rows.length, 'trials graded and checked for publication.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2]);
