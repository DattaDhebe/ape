// Descriptive replay of a separate, earlier study. A correct grade and
// receipt of a source are distinct checks. No file selector was used there.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { sha256 } from '../../run.mjs';
import { protocol, source } from '../tool-guide/run.mjs';
import { summarize } from '../tool-guide/summary.mjs';

export async function receipts() {
  const raw = await source('evidence.json');
  assert.equal(sha256(raw), '0c29e7ea66198f9c5c8e161516c03dd26442d1e905c83f247c24943395919c9e');
  const study = await protocol();
  const evidence = JSON.parse(raw);
  const data = summarize(study, evidence);
  const rows = [];
  for (const agent of Object.keys(study.plan.agents)) {
    for (const setup of ['baseline', 'counts', 'optimized']) {
      const records = data.pairs.filter(p => p.agent === agent && p[setup].needsSource);
      assert.equal(records.length, 12);
      for (const received of [false, true]) {
        const group = records.filter(p => !!p[setup].sourceReceived === received);
        const usage = group.map(p => p[setup]);
        assert.ok(usage.every(u => !u.unknown));
        const graded = group.filter(p => evidence.blocks.find(b => b.agent === agent && b.arm === setup &&
          b.repeat === p.repeat).trials.find(t => t.id === p.id).grade).length;
        const sum = key => usage.reduce((n, u) => n + Number(u[key]), 0);
        const { input, output, cacheRead, cacheWrite } = data.rates;
        const fresh = sum('input'), read = sum('cacheRead'), write = sum('cacheWrite'), out = sum('output');
        const usd = (fresh * input + out * output + read * cacheRead + write * cacheWrite) / 1e6 + sum('extraCost');
        rows.push({ agent, setup, received, attempts: group.length, graded, passed: sum('pass'), calls: sum('calls'),
          tokens: fresh + read + write + out, estimatedUSD: usd });
      }
    }
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.table(await receipts());
