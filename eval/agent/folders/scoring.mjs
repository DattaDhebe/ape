import { gradeRepair, runSuite } from './grade.mjs';
import { exactAnswer, wordCount, writingPass } from './content.mjs';

export function writingRange(item) {
  const [, lo, hi] = /(\d+)\u2013(\d+) word/.exec(item.request);
  return [Number(lo), Number(hi)];
}

// The ordinary requests ask for a repair and new regression tests. Do
// not require an extra tool turn that the user did not ask for. Run the
// saved code, including its own test suite, independently of the agent.
export async function grade(item, row, votes) {
  const delivered = row.status === 'complete';
  if (row.status === 'unmetered') return { pass: false };
  if (item.workload === 'code') {
    const { source, tests } = JSON.parse(row.answer);
    const { working, validTests, coverage, required } = await gradeRepair(item, source, tests);
    const { failed, total } = await runSuite(item, source, tests);
    const added = validTests ? total - item.publicTests.length : null;
    const saved = kind => row.tools.some(t => t.tool === 'write_file' && t.kind === kind && t.ok);
    const pass = delivered && saved('source') && saved('tests') && working &&
      validTests && coverage === required && failed === 0;
    return { pass, working, validTests, coverage, required, added, failed };
  }
  if (!delivered) return { pass: false };
  if (item.workload !== 'writing') return { pass: exactAnswer(item, row.answer) };
  const [lo, hi] = writingRange(item);
  const words = wordCount(row.answer);
  const pass = writingPass(votes) && lo <= words && words <= hi;
  return { pass, words, votes };
}
