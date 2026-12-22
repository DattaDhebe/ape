import { testTiming } from '../../../profiles/test-request.mjs';

function tally(cases) {
  const summary = { now: 0, before: 0, controls: 0, abstained: 0, missed: 0, wrong: 0, total: cases.length };
  for (const { request, expected } of cases) {
    if (![null, 'before', 'now'].includes(expected)) throw new Error('Unknown timing.');
    const actual = testTiming(request);
    if (!expected) summary.controls++;
    if (actual === expected) summary[actual ?? 'abstained']++;
    else summary[actual ? 'wrong' : 'missed']++;
  }
  return summary;
}

// Labels are for evaluation only. The selector receives the request alone.
export function audit(cases, items) {
  if (cases.length !== 48 || new Set([...cases, ...items].map(t => t.request)).size !== cases.length + items.length) {
    throw new Error('Expected independent requests.');
  }
  const intent = tally(cases);
  const tasks = tally(items.map(({ id, request, file, inline }) => ({
    request, expected: file ? (/[135]$/.test(id) ? 'before' : null) : inline ? null : 'now',
  })));
  return { intent, tasks, wrong: intent.wrong + tasks.wrong };
}
