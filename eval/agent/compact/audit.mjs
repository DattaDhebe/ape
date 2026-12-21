import { compactRole } from '../../../profiles/compact.mjs';

const topics = ['code', 'extraction', 'classification', 'writing'];

// This screen runs after the selector is frozen. A missed opportunity
// leaves the native setup active. A wrong choice blocks rollout.
export function inspectSelection(examples) {
  if (!Array.isArray(examples) || examples.length !== 96 ||
      new Set(examples.map(t => t.request)).size !== examples.length) throw new Error('Invalid audit size.');
  const tally = Object.fromEntries([...topics, 'controls'].map(k =>
    [k, { requests: 0, correctGuide: 0, unchanged: 0, wrong: 0 }]));
  for (const item of examples) {
    const { request, topic } = item;
    if (typeof request !== 'string' || !request.trim() || !(topic === null || topics.includes(topic)) ||
        Object.keys(item).sort().join() !== 'request,topic') throw new Error('Invalid audit example.');
    const selected = compactRole(request, true)?.topic ?? null;
    const group = tally[topic ?? 'controls'];
    group.requests++;
    if (selected === null) group.unchanged++;
    else if (selected === topic) group.correctGuide++;
    else group.wrong++;
  }
  const eligible = topics.every(t => tally[t].correctGuide > 0) && Object.values(tally).every(t => !t.wrong);
  if (topics.some(t => tally[t].requests !== 12) || tally.controls.requests !== 48) {
    throw new Error('Unbalanced guide audit.');
  }
  return { tally, eligible };
}
