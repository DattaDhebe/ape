import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { sha256 } from '../../run.mjs';
import { withProjects } from '../precheck/fixture.mjs';
import { protocol, collect, readLedger, source } from './run.mjs';
import { report } from './report.mjs';

// Use a separate clean checkout for this run. The original collector uses
// exclusive creation of one ledger, so neither study can overwrite the other.
export async function replication() {
  const raw = await source('replication-plan.json');
  const spec = JSON.parse(raw);
  const base = await protocol();
  const reference = JSON.parse(await source('../plan.json'));
  if (spec.study !== base.planSha256 || spec.runner !== sha256(await source('replication.mjs')) ||
      !same(spec.runtime, reference.runtime) || !same(base.plan.agents, reference.agents)) {
    throw new Error('Changed replication inputs.');
  }
  return { ...base, planSha256: sha256(raw), plan: { ...base.plan, runtime: spec.runtime } };
}

export const replicateResults = async () =>
  report(await replication(), JSON.parse(await source('replication.json')));

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const study = await replication();
  switch (process.argv[2]) {
    case 'audit':
      console.log(study.planSha256, study.plan.runtime.model, study.items.length, 'tasks', study.blocks.length, 'blocks');
      break;
    case 'collect':
      await withProjects(open => collect(study, open));
      break;
    case 'score': {
      const data = await readLedger(study);
      report(study, data);
      const blocks = data.blocks.map(({ trials, ...meta }) => '    ' + JSON.stringify(meta).slice(0, -1) +
        ',"trials":[\n      ' + trials.map(t => JSON.stringify(t)).join(',\n      ') + '\n    ]}');
      const text = '{\n  "planSha256": "' + data.planSha256 + '",\n  "blocks": [\n' + blocks.join(',\n') + '\n  ]\n}\n';
      if (!same(JSON.parse(text), data)) throw new Error('Export mismatch.');
      await writeFile(new URL('replication.json', import.meta.url), text, { flag: 'wx' });
      console.log('Scored', study.blocks.length, 'blocks');
      break;
    }
    case 'verify':
      console.log(JSON.stringify(await replicateResults(), null, 2));
      break;
    default: throw new Error('Choose audit, collect, score or verify.');
  }
}
