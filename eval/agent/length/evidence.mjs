import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readText } from '../../run.mjs';
import { blind } from '../report.mjs';
import { majority, reviewPanel } from '../prefix/report.mjs';
import { gradeCode } from '../code-grade.mjs';
import { exactAnswer } from '../folders/content.mjs';
import { countWords } from '../../../profiles/word-range.mjs';
import { summarize } from './report.mjs';

const file = new URL('evidence.json', import.meta.url);
const dense = a => Array.isArray(a) && Object.keys(a).length === a.length &&
  Object.keys(a).every((key, i) => key === String(i));
const integer = n => Number.isSafeInteger(n) && n >= 0;
const fields = (row, keys) => {
  assert.ok(row && typeof row === 'object' && !Array.isArray(row));
  assert.deepEqual(Object.keys(row).sort(), keys.split(' ').sort());
};

// Dedupe by task and verbatim answer. Both attempts get the same blind
// treatment, even for out-of-range drafts. Blank text cannot earn credit.
export function reviewForm({ items }, ledger) {
  const trials = [];
  for (const { id, answers, calls } of ledger) {
    assert.ok(dense(answers) && answers.length === calls.length);
    for (const answer of answers) {
      assert.equal(typeof answer, 'string');
      if (answer.trim()) trials.push({ id, answer });
    }
  }
  return blind(items, [{ trials }]).map(row => ({ ...row, words: countWords(row.answer) }));
}

async function control(item, answer) {
  if (item.workload !== 'code') return exactAnswer(item, answer);
  // Both fixes require only the complete function. A fenced answer fails
  // the requested format even if it would pass the execution checks.
  return /^\s*function\s+solve\s*\([\s\S]*\}\s*;?\s*$/.test(answer) && gradeCode(answer, item.tests);
}

function draft(item, index, reviews) {
  if (index === null) return { range: false, rubric: false };
  assert.ok(integer(index) && index < reviews.length);
  const { id, words, votes } = reviews[index];
  assert.equal(id, item.id);
  return { range: words >= item.lo && words <= item.hi, rubric: majority(votes) === '1111' };
}

function outcome(row, item, reviews) {
  const writing = item.workload === 'writing';
  const grades = writing ? row.reviews.map(index => draft(item, index, reviews)) : row.grades;
  const delivered = row.status === 'complete';
  const retried = row.calls.length + Number(row.status === 'unmetered') === 2;
  const before = (delivered || retried) && grades[0];
  const after = delivered && grades.at(-1);
  const passed = value => writing ? !!value && value.range && value.rubric : !!value;
  const first = passed(before), success = passed(after);
  if (!writing) return { first, success };
  return { first, success, firstInRange: !!before?.range, finalInRange: !!after?.range,
    firstRubric: !!before?.rubric, finalRubric: !!after?.rubric, retried };
}

export async function record(study, ledger, forms) {
  const { planSha256, items } = study;
  const panel = reviewPanel(reviewForm(study, ledger), forms);
  const reviews = panel.map(({ request, words, votes }) => {
    const item = items.find(t => t.request === request && t.workload === 'writing');
    return { id: item.id, words, votes };
  });
  const rows = [];
  for (const { agent, arm, repeat, id, calls, status, answers } of ledger) {
    const item = items.find(t => t.id === id);
    const row = { agent, arm, repeat, id, calls, status };
    if (item.workload === 'writing') {
      row.reviews = answers.map(answer => answer.trim() ?
        panel.findIndex(p => p.request === item.request && p.answer === answer) : null);
    } else {
      row.grades = [];
      for (const answer of answers) row.grades.push(await control(item, answer));
    }
    const { first, success } = outcome(row, item, reviews);
    rows.push({ ...row, first, success });
  }
  const data = { planSha256, rows, reviews };
  verify(study, data);
  return data;
}

function writingMetrics(rows) {
  const count = key => rows.filter(r => r[key]).length;
  const changed = (from, to) => rows.filter(r => !r[from] && r[to]).length;
  return {
    writingAttempts: rows.length, writingRetries: count('retried'),
    firstInRange: count('firstInRange'), finalInRange: count('finalInRange'),
    rangeRecovered: changed('firstInRange', 'finalInRange'), rangeRegressed: changed('finalInRange', 'firstInRange'),
    firstRubric: count('firstRubric'), finalRubric: count('finalRubric'),
    rubricRecovered: changed('firstRubric', 'finalRubric'), rubricRegressed: changed('finalRubric', 'firstRubric'),
  };
}

export function verify(study, data) {
  fields(data, 'planSha256 rows reviews');
  assert.match(data.planSha256, /^[a-f0-9]{64}$/);
  assert.equal(data.planSha256, study.planSha256);
  const results = summarize(data.rows, study.plan, study.items);
  assert.ok(dense(data.reviews));
  for (const review of data.reviews) {
    fields(review, 'id words votes');
    assert.ok(integer(review.words) && review.words <= 65536 && dense(review.votes));
    majority(review.votes);
  }
  const seen = new Set();
  const writing = [];
  for (const row of data.rows) {
    const item = study.items.find(t => t.id === row.id);
    const key = item.workload === 'writing' ? 'reviews' : 'grades';
    fields(row, 'agent arm repeat id calls status first success ' + key);
    assert.ok(dense(row[key]) && row[key].length === row.calls.length);
    if (key === 'grades') assert.ok(row.grades.every(g => typeof g === 'boolean'));
    else for (const index of row.reviews) if (index !== null) seen.add(index);
    const facts = outcome(row, item, data.reviews);
    assert.equal(row.first, facts.first);
    assert.equal(row.success, facts.success);
    if (key === 'reviews') writing.push({ ...facts, agent: row.agent, arm: row.arm, repeat: row.repeat });
  }
  assert.equal(seen.size, data.reviews.length, 'Every review must refer to a measured draft.');
  for (const group of results) {
    for (const arm of ['baseline', 'optimized']) {
      const rows = writing.filter(t => t.agent === group.agent && t.arm === arm &&
        (group.workload === 'all' || group.workload === 'writing') &&
        (group.repeat === 'all' || t.repeat === group.repeat));
      Object.assign(group[arm], writingMetrics(rows));
    }
  }
  return results;
}

export async function published() {
  const { protocol } = await import('./run.mjs');
  return verify(await protocol(), JSON.parse(await readText(file)));
}

async function main(action) {
  if (action === 'verify') {
    const percent = n => n === null ? 'undefined' : (100 * n).toFixed(2) + '%';
    for (const r of await published()) {
      const { agent, workload, repeat, baseline: a, optimized: b } = r;
      console.log(agent, workload, repeat, 'first', a.first, b.first, 'eventual', a.passes, b.passes,
        'of', a.attempts, 'retries', b.retries, 'recovered', b.recovered, 'regressed', b.regressed,
        'discounted', percent(r.savings), 'full', percent(r.fullSavings),
        r.inconclusive ? 'inconclusive' : r.meetsTarget ? 'meets target' : 'below target');
      if (workload === 'writing') console.log('In range before and after', b.firstInRange, b.finalInRange,
        'rubric passes', b.firstRubric, b.finalRubric);
    }
    return;
  }
  if (!['blind', 'record', 'replay', 'replicate'].includes(action)) throw new Error('Use blind, record, replay, replicate or verify.');
  const { local, protocol, readLedger } = await import('./run.mjs');
  const study = await protocol();
  const ledger = await readLedger(study);
  const forms = [1, 2, 3].map(n => join(local, 'length-review-' + n + '.local.json'));
  const create = { flag: 'wx', mode: 0o600 };
  if (action === 'blind') {
    const original = reviewForm(study, ledger);
    for (const path of forms) await writeFile(path, JSON.stringify(original, null, 2) + '\n', create);
    console.log(original.length, 'distinct writing responses for blinded review.');
    return;
  }
  const votes = await Promise.all(forms.map(async path => JSON.parse(await readText(path))));
  const data = await record(study, ledger, votes);
  if (action === 'replay') {
    assert.deepEqual(JSON.parse(await readText(file)), data);
    console.log('Reproduced all 144 session grades and usage records.');
    return;
  }
  const path = action === 'record' ? file : join(local, 'length-replication.local.json');
  const list = rows => '[\n    ' + rows.map(row => JSON.stringify(row)).join(',\n    ') + '\n  ]';
  const text = '{\n  "planSha256": "' + data.planSha256 + '",\n  "rows": ' + list(data.rows) +
    ',\n  "reviews": ' + list(data.reviews) + '\n}\n';
  assert.deepEqual(JSON.parse(text), data);
  await writeFile(path, text, create);
  console.log(data.rows.length, 'anonymous sessions and', data.reviews.length, 'reviews recorded.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2]);
