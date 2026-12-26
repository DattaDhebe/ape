import { isDeepStrictEqual } from 'node:util';
import { oneObject } from '../../../profiles/installed-json.mjs';
import { countWords } from '../../../profiles/word-range.mjs';
import { gradeCode } from '../code-grade.mjs';
import { majority, reviewPanel } from '../prefix/report.mjs';
import { blind } from '../report.mjs';

const units = ['input', 'output', 'cacheRead', 'cacheWrite'];
const count = n => Number.isSafeInteger(n) && n >= 0;
const dense = a => Array.isArray(a) && Object.keys(a).length === a.length &&
  Object.keys(a).every((key, i) => key === String(i));
function check(ok, message) {
  if (!ok) throw new Error(message);
}

function fields(row, names) {
  check(row && typeof row === 'object' && !Array.isArray(row) &&
    isDeepStrictEqual(Object.keys(row).sort(), names.split(' ').sort()), 'Unexpected evidence fields.');
}

function charge({ status, calls }, plan) {
  check(['complete', 'exit', 'limit', 'unmetered'].includes(status) && dense(calls) &&
    calls.length === Number(status !== 'unmetered'), 'Expected one attempted call.');
  if (!calls.length) return;
  const [c] = calls;
  fields(c, 'input output cacheRead cacheWrite extraCost');
  const input = c.input + c.cacheRead + c.cacheWrite;
  check(c.extraCost === 0 && units.every(k => count(c[k])) && input > 0 &&
    c.output > 0 && c.output <= plan.output && input + c.output < plan.context, 'Invalid usage.');
}

// Use the same frozen delivery order for private grading and public replay.
function ordered({ plan, items, blocks }, rows, columns) {
  check(dense(rows), 'Invalid rows.');
  const byId = new Map(items.map(t => [t.id, t]));
  check(byId.size === items.length && new Set(items.map(t => t.request)).size === items.length,
    'Ambiguous task identity.');
  const tasks = [];
  for (const { agent, arm, repeat, schedule } of blocks) {
    for (const id of schedule) {
      const row = rows[tasks.length];
      fields(row, 'agent arm repeat id status calls ' + columns);
      check(byId.has(id) && row.id === id && row.agent === agent && row.arm === arm && row.repeat === repeat,
        'Mismatched delivery.');
      charge(row, plan);
      tasks.push(byId.get(id));
    }
  }
  check(tasks.length === rows.length, 'Unexpected delivery.');
  return tasks;
}

export function reviewForm(study, ledger) {
  const items = ordered(study, ledger, 'answer');
  const trials = ledger.filter(({ status, answer }, i) => {
    check(typeof answer === 'string' && (status === 'complete' || answer === ''), 'Invalid private answer.');
    return items[i].workload === 'writing' && status === 'complete';
  });
  // Deduplicate only within the same request. No client, setup, position
  // or usage metadata goes to a reviewer.
  return blind(study.items, [{ trials }]).map(row => ({ ...row, words: countWords(row.answer) }));
}

function writing(item, review) {
  const { id, words, votes } = review;
  check(item.id === id, 'Review assigned to another task.');
  const bounded = item.lo !== undefined || item.hi !== undefined;
  if (bounded) check(count(item.lo) && count(item.hi) && item.lo > 0 && item.lo <= item.hi,
    'Invalid writing range.');
  const fits = !bounded || (words >= item.lo && words <= item.hi);
  return words > 0 && fits && majority(votes) === '1111';
}

async function grade(item, answer) {
  if (item.workload === 'classification') return answer.trim() === item.expected;
  if (item.workload === 'extraction') {
    return oneObject(answer) && isDeepStrictEqual(JSON.parse(answer), item.expected);
  }
  check(item.workload === 'code', 'Unknown workload.');
  // The shared grader also accepts Markdown fences. Here the contract
  // requires the bare declaration and preservation of every input.
  return /^\s*function\s+solve\s*\(/.test(answer) &&
    gradeCode(answer, item.tests.map(t => ({ ...t, preserveInput: true })));
}

export async function record(study, ledger, forms) {
  check(dense(forms) && forms.every(dense), 'Incomplete panel.');
  const panel = reviewPanel(reviewForm(study, ledger), forms);
  const reviews = panel.map(({ request, words, votes, answer }) => {
    check(answer.trim() || votes.every(v => v === '0000'), 'Blank answer received credit.');
    return { id: study.items.find(t => t.request === request).id, words, votes };
  });
  const rows = [];
  for (const { agent, arm, repeat, id, status, calls, answer } of ledger) {
    const item = study.items.find(t => t.id === id);
    let review = null, success = false;
    if (status === 'complete') {
      if (item.workload === 'writing') {
        review = panel.findIndex(r => r.request === item.request && r.answer === answer);
        check(review >= 0, 'Missing writing review.');
        success = writing(item, reviews[review]);
      } else success = await grade(item, answer);
    }
    rows.push({ agent, arm, repeat, id, status, calls: structuredClone(calls), success, review });
  }
  return verify(study, { planSha256: study.planSha256, rows, reviews });
}

// Public observations can reproduce rubric decisions and word count
// checks. Rerunning tests and recounted lengths requires private replay.
export function verify(study, data) {
  fields(data, 'planSha256 rows reviews');
  check(data.planSha256 === study.planSha256 && /^[0-9a-f]{64}$/.test(data.planSha256) &&
    dense(data.reviews), 'Wrong comparison or incomplete reviews.');
  const tasks = ordered(study, data.rows, 'success review');
  for (const r of data.reviews) {
    fields(r, 'id words votes');
    check(count(r.words) && r.words <= 65536 && dense(r.votes), 'Invalid review.');
    majority(r.votes);
  }
  const used = new Set();
  for (const [i, { status, success, review }] of data.rows.entries()) {
    check(typeof success === 'boolean' && (status === 'complete' || !success), 'Invalid outcome.');
    if (tasks[i].workload === 'writing' && status === 'complete') {
      check(count(review) && review < data.reviews.length, 'Missing writing review.');
      check(success === writing(tasks[i], data.reviews[review]), 'Inconsistent writing outcome.');
      used.add(review);
    } else check(review === null, 'Unexpected review.');
  }
  check(used.size === data.reviews.length, 'Unused writing review.');
  return data;
}
