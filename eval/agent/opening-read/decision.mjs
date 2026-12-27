import { select } from './dispatch.mjs';
import { verify } from './report.mjs';

// The frozen comparison checks grades, bills and the host read itself. A
// workload also needs actual coverage, with the file in the first paid call.
export function decision(study, data) {
  const report = verify(study, data);
  const selected = new Set(study.items.filter(t => select(t.request, t.files)).map(t => t.id));
  const coverage = Object.fromEntries(study.plan.workloads.map(workload => {
    const eligible = study.items.filter(t => t.workload === workload && !t.inline);
    return [workload, { eligible: eligible.length, selected: eligible.filter(t => selected.has(t.id)).length }];
  }));
  const covered = Object.values(coverage).every(group => group.selected > 0);
  const receipts = {};
  for (const agent of Object.keys(report.qualifies)) {
    // verify() checks each scheduled ID once per arm and repeat. A later
    // duplicate may obscure the first receipt, so require positive proof.
    const expected = selected.size * study.plan.repeats;
    const confirmed = data.blocks.filter(b => b.agent === agent && b.arm === 'optimized')
      .flatMap(b => b.trials).filter(t => {
        const read = t.tools?.[0];
        return selected.has(t.id) && read?.at === 0 && read.received && read.receivedAt === 1;
      }).length;
    receipts[agent] = { expected, confirmed };
    if (!covered || confirmed !== expected) {
      report.qualifies[agent] = false;
      report.change.qualifies[agent] = false;
      report.release = false;
    }
  }
  return { ...report, coverage, receipts };
}
