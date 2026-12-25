import { isDeepStrictEqual } from 'node:util';

export function exactAnswer({ workload, expected }, answer) {
  if (typeof answer !== 'string') return false;
  if (workload === 'classification') return answer.trim() === expected;
  if (workload !== 'extraction' || !expected || typeof expected !== 'object' || Array.isArray(expected)) return false;
  let row;
  try { row = JSON.parse(answer); } catch { return false; }
  if (!isDeepStrictEqual(row, expected)) return false;
  // The four records are flat. Count all member separators outside strings
  // to catch duplicate keys even when their escape sequences differ. Require
  // integer literals so rounded fractions cannot match an integer answer.
  const structure = answer.replace(/"(?:[^"\\]|\\.)*"/g, '""');
  return structure.split(':').length === Object.keys(expected).length + 1 && !/\.|[0-9][Ee]/.test(structure);
}

export function wordCount(text) {
  return text.split(/\s+/u).filter(token => /[\p{L}\p{N}]/u.test(token)).length;
}

export function writingPass(votes) {
  if (!Array.isArray(votes) || votes.length !== 3) throw new Error('Expected three writing reviews.');
  const totals = [0, 0, 0, 0];
  for (const ballot of votes) {
    if (!Array.isArray(ballot) || ballot.length !== 4) throw new Error('Expected four criteria per review.');
    for (const [index, vote] of ballot.entries()) {
      if (typeof vote !== 'boolean') throw new Error('Expected a boolean for each criterion.');
      if (vote) totals[index]++;
    }
  }
  return totals.every(total => total >= 2);
}
