// Retrospective comparison of user receipts with the independent repair grade.
// The study did not test giving that grade to the agent.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { published } from './evidence.mjs';

export function secondCheck({ study, data, results }) {
  const suites = new Map();
  for (const { id, workload, report } of study.items) {
    if (workload !== 'code') continue;
    assert.ok(report === 'focus' || report === 'green');
    suites.set(id, report === 'focus' ? 8 : 57);
  }
  const approved = new Set(data.grades.filter(g => suites.has(g.task) &&
    g.votes.filter(v => v === '1').length >= 2).map(g => g.id));

  function count(blocks) {
    const trials = blocks.flatMap(b => b.rows.filter(t => suites.has(t.id)));
    const unknown = trials.filter(t => t.status === 'unmetered').length;
    const green = trials.filter(t => t.status === 'complete' && t.user?.[1]?.[1] === suites.get(t.id));
    const greenFailed = green.filter(t => t.working === false).length;
    const working = green.filter(t => t.working === true);
    assert.equal(greenFailed + working.length, green.length);
    const earned = working.filter(t => t.user[0] && approved.has(t.review)).length;
    return { attempts: trials.length, unknown, green: green.length, greenFailed, greenWorking: working.length, earned };
  }

  const rows = [];
  for (const result of results.filter(r => r.group === 'code')) {
    const { agent, repeat } = result;
    for (const arm of ['baseline', 'optimized']) {
      const counts = count(data.blocks.filter(b => b.agent === agent && b.arm === arm &&
        (!repeat || b.repeat === repeat)));
      const { attempts, unknown, passes } = result[arm];
      assert.deepEqual([counts.attempts, counts.unknown, counts.earned], [attempts, unknown, passes]);
      rows.push({ agent, arm, repeat, ...counts });
    }
  }
  return { rows, total: count(data.blocks) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { rows, total } = secondCheck(await published());
  console.log('Retrospective only. Green counts final public passes delivered to the user.');
  console.log('GreenFailed and greenWorking split those receipts by independent grade. Earned counts scored deliveries.');
  console.table([...rows.map(r => ({ ...r, repeat: r.repeat || 'both' })),
    { agent: 'all', arm: 'both', repeat: 'both', ...total }]);
}
