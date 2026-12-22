import { testOrder, reportRequested } from './declined.mjs';

function measures(cases) {
  const result = { total: cases.length, controls: 0, abstained: 0, both: 0, after: 0, missed: 0, wrong: 0 };
  for (const { expected, request } of cases) {
    if (![null, 'both', 'after'].includes(expected) || !request) throw new Error('Invalid test order.');
    const actual = testOrder(request);
    if (!expected) result.controls++;
    if (expected === actual) result[expected || 'abstained']++;
    else result[actual ? 'wrong' : 'missed']++;
  }
  return result;
}

export function audit(examples, items) {
  if (examples.length !== 52 || new Set([...examples, ...items].map(x => x.request)).size !== 52 + items.length) {
    throw new Error('Missing or duplicate example.');
  }
  const intent = measures(examples);
  const tasks = measures(items.map(t => ({ request: t.request,
    expected: t.file ? (/[135]$/.test(t.id) ? 'both' : 'after') : null })));
  const compact = Object.fromEntries(['code', 'extraction', 'classification', 'writing'].map(name =>
    [name, items.filter(t => t.workload === name && reportRequested(t.request)).length]));
  const controls = items.filter(t => t.inline && reportRequested(t.request)).length;
  return { intent, tasks, compact, controls, wrong: intent.wrong + tasks.wrong + controls };
}
