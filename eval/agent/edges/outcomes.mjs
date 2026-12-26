// Secondary diagnostic. Partition by eligibility before observing agent
// behavior, on the same task IDs in both arms, whether or not a read ran.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { published } from './evidence.mjs';
import { auditTrial } from './report.mjs';
import { suggest } from './screen.mjs';

export async function outcomes({ study, data, results }) {
  const code = new Map();
  for (const item of study.items.filter(t => t.workload === 'code')) {
    const { hint, probes } = await suggest(item.files[item.file], item.publicTests);
    code.set(item.id, { item, eligible: !!hint, probes });
  }
  const approved = new Set(data.grades.filter(g => code.has(g.task) &&
    g.votes.filter(v => v === '1').length >= 2).map(g => g.id));
  const rows = [];
  for (const result of results.filter(r => r.group === 'code')) {
    const { agent, repeat } = result;
    for (const arm of ['baseline', 'optimized']) {
      const totals = result[arm];
      const trials = data.blocks.filter(b => b.agent === agent && b.arm === arm && (!repeat || b.repeat === repeat))
        .flatMap(b => b.rows.filter(r => code.has(r.id)).map(row => {
          const { item, probes, eligible } = code.get(row.id);
          const facts = auditTrial(study.plan, b, item, row);
          const exposed = row.edge?.[2] === true;
          if (row.edge) {
            assert.equal(row.edge[1], probes);
            assert.equal(exposed, eligible && row.edge[0] <= row.charges.length);
          }
          const publicPass = row.status === 'complete' && row.user?.[1]?.[1] === facts.total;
          return { eligible, exposed, exact: row.edge?.[3] === true, working: row.working === true,
            delivered: facts.valid && approved.has(row.review), publicPass,
            publicOnly: publicPass && row.working === false, unknown: row.status === 'unmetered' };
        }));
      const split = [true, false].map(eligible => {
        const group = trials.filter(t => t.eligible === eligible);
        return { agent, arm, repeat, eligible, attempts: group.length,
          ...Object.fromEntries(['exposed', 'exact', 'working', 'publicPass', 'publicOnly', 'delivered', 'unknown']
            .map(k => [k, group.filter(t => t[k]).length])) };
      });
      for (const [key, name] of Object.entries({ exposed: 'hints', exact: 'adopted', working: 'working',
        attempts: 'attempts', delivered: 'passes', unknown: 'unknown' })) {
        assert.equal(split[0][key] + split[1][key], totals[name]);
      }
      rows.push(...split);
    }
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log('Eligibility means an isolated candidate passed both project cases, regardless of the agent’s actions.');
  console.table(await outcomes(await published()));
}
