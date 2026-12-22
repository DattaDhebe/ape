import { codingRequest } from '../../../profiles/coding-delivery.mjs';
import { wantsObject } from '../../../profiles/installed-json.mjs';
import { sha256 } from '../../run.mjs';
import { source } from './protocol.mjs';
import { verify } from './verify.mjs';

export async function audit(study) {
  const raw = await source('safeguard.json');
  const spec = JSON.parse(raw);
  if (spec.study !== study.planSha256) throw new Error('Unexpected study.');
  for (const [file, digest] of Object.entries(spec.sources)) {
    if (sha256(await source(file)) !== digest) throw new Error('Changed safeguard input.');
  }
  const probes = JSON.parse(await source('code-controls.json'));
  if (probes.length !== 30 || probes.some(p => typeof p !== 'string' || !p.trim()) ||
      new Set([...probes, ...JSON.parse(await source('controls.json')), ...study.items.map(t => t.request)]).size !== 101) {
    throw new Error('Incorrect safeguard controls.');
  }
  const declined = study.items.filter(t => wantsObject(t.request) && !codingRequest(t.request)).map(t => t.id);
  if (study.items.some(t => codingRequest(t.request) && !wantsObject(t.request))) throw new Error('Newly enabled request.');
  return { planSha256: sha256(raw), declined, originalErrors: probes.filter(wantsObject).length,
    guardedErrors: probes.filter(codingRequest).length };
}

// A separate, stricter release decision. This does not change the frozen
// experiment. On a new abstention both consumers pay the entire raw path,
// including its recorded retry, and get the original outcomes.
export async function safeguarded(study, data) {
  const first = verify(study, data);
  const { planSha256, declined, originalErrors, guardedErrors } = await audit(study);
  const copy = structuredClone(data);
  for (const block of copy.blocks) {
    for (const row of block.trials) {
      if (!declined.includes(row.id)) continue;
      for (const call of row.calls) {
        call.delivered = call.raw;
        call.changed = false;
      }
    }
  }
  const report = verify(study, copy);
  for (const agent of Object.keys(report.enabled)) {
    report.enabled[agent] &&= first.enabled[agent] && !guardedErrors;
  }
  report.selection = { ...report.selection, eligible: study.items.filter(t =>
    t.workload === 'extraction' && codingRequest(t.request)).length };
  return { ...report, planSha256, originalErrors, guardedErrors, declined: declined.length };
}
