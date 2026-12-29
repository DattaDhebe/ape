import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { gradeCode } from '../code-grade.mjs';
import { blind } from '../report.mjs';
import { majority, reviewPanel } from '../prefix/report.mjs';
import { oneObject } from '../../../profiles/installed-json.mjs';
import { countWords } from '../../../profiles/word-range.mjs';

export function form(study, trials) {
  const complete = trials.filter(t => t.status === 'complete' && t.answer.trim());
  return blind(study.items, [{ trials: complete }]).map(r => ({ ...r, words: countWords(r.answer) }));
}

export function writing(item, review) {
  return !!review && item.id === review.id && review.words >= item.lo && review.words <= item.hi &&
    majority(review.votes) === '1111';
}

export async function exact(item, text) {
  switch (item.workload) {
    case 'code': return /^\s*function\s+solve\s*\(/.test(text) && gradeCode(text, item.tests);
    case 'extraction': return oneObject(text) && isDeepStrictEqual(JSON.parse(text), item.expected);
    case 'classification': return text.trim() === item.expected;
    default: throw Error('Unexpected workload.');
  }
}

// Only the matching observer and the collector handle private text.
// Export votes, answer grades and metering through a fixed allowlist.
export async function record(study, trials, forms) {
  assert.equal(trials.length, 288);
  const panel = reviewPanel(form(study, trials), forms);
  const reviews = panel.map(({ request, words, votes }) => ({
    id: study.items.find(t => t.request === request).id, words, votes,
  }));
  const rows = [];
  for (const { agent, arm, repeat, id, status, usage, answer } of trials) {
    const item = study.items.find(t => t.id === id);
    const draft = item.workload === 'writing';
    const review = draft && answer.trim() ? panel.findIndex(p => p.request === item.request && p.answer === answer) : null;
    assert.ok(review === null || review >= 0);
    const first = status === 'complete' && (draft ? writing(item, reviews[review]) : await exact(item, answer));
    const { input, output, cacheRead, cacheWrite, extraCost } = usage ?? {};
    const call = usage ? { input, output, cacheRead, cacheWrite, extraCost } : null;
    rows.push({ agent, arm, repeat, id, status, first, success: first, review, call });
  }
  return { hash: study.hash, rows, reviews };
}
