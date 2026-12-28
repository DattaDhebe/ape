// Read only the published attempts. A passing check during an edit and a
// passing saved answer are different observations, with different denominators.
import { pathToFileURL } from 'node:url';
import * as feedback from './suite-feedback/run.mjs';
import * as afterEdit from './after-edit/run.mjs';
import { verify as verifyFeedback } from './suite-feedback/report.mjs';
import { verify as verifyAfterEdit } from './after-edit/verify.mjs';

function tally(study, agent, blocks, ids) {
  const rows = blocks.filter(b => b.agent === agent).flatMap(b =>
    b.trials.filter(t => ids.has(t.id)).map(t => ({ arm: b.arm, t })));
  const graded = rows.filter(({ t }) => t.status !== 'unmetered');
  const saved = graded.filter(({ t }) => typeof t.publicPassed === 'boolean');
  // The scorer runs both public suites on every final save. Executable
  // also requires the expected function format and all eight hidden cases.
  const green = saved.filter(({ t }) => t.publicPassed);
  const working = green.filter(({ t }) => t.executable);
  // Only the reporter arm makes the extra suite conditional on a
  // focused pass. Count tool runs here, even if the file was edited again.
  const checks = graded.filter(r => r.arm === 'optimized').flatMap(({ t }) =>
    t.tools.filter(a => a.tool === 'check' && a.extra).map(a => ({ id: t.id, ok: a.ok })));
  const failures = checks.filter(c => !c.ok);
  return {
    study, agent, attempts: rows.length, ungraded: rows.length - graded.length,
    noSave: graded.length - saved.length, saved: saved.length,
    publicPassed: green.length, failedFullCheck: green.length - working.length,
    incompleteWorking: working.filter(({ t }) => t.status !== 'complete').length,
    missingReceipts: working.filter(({ t }) => t.status === 'complete' && !t.grade).length,
    delivered: working.filter(({ t }) => t.pass).length,
    regressionRuns: checks.length, regressionFailures: failures.length,
    regressionTasksFailed: [...new Set(failures.map(c => c.id))],
  };
}

export async function audit() {
  const results = [];
  for (const [name, runner, verify] of [
    ['suite-feedback', feedback, verifyFeedback],
    ['after-edit', afterEdit, verifyAfterEdit],
  ]) {
    const study = await runner.protocol();
    const data = JSON.parse(await runner.source('evidence.json'));
    verify(study, data);
    const ids = new Set(study.items.filter(t => t.workload === 'code').map(t => t.id));
    for (const agent of Object.keys(study.plan.agents)) results.push(tally(name, agent, data.blocks, ids));
  }
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(await audit(), null, 2));
}
