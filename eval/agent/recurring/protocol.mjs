import { readText, sha256 } from '../../run.mjs';
import { recordRequest } from '../../../profiles/recurring.mjs';

export const source = name => readText(new URL(name, import.meta.url));
export const workloads = ['extraction', 'classification', 'code', 'writing'];
export const agents = ['codex', 'claude'];
export const arms = ['baseline', 'installed', 'recurring'];
export const units = ['input', 'cacheRead', 'cacheWrite', 'output', 'extraCost'];
export const active = (b, task) => b.arm === 'recurring' && !!task.approved;

export async function protocol() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  for (const [name, checksum] of Object.entries(plan.sources)) {
    if (sha256(await source(name)) !== checksum) throw new Error('Study input changed: ' + name);
  }
  const approvals = [], items = [];
  for (const workload of workloads.slice(0, 2)) {
    const workflows = JSON.parse(await source(workload + '.json'));
    for (const { id, instruction, language, cases } of workflows) {
      const approved = plan.approved.includes(id);
      if (cases.length !== (approved ? 3 : 1) ||
          new Set(cases.map(t => JSON.stringify(t.expected))).size !== cases.length) throw new Error('Bad examples.');
      if (approved) approvals.push({ instruction, workload });
      for (const [i, { data, expected }] of cases.entries()) {
        items.push({ id: id + '-' + (i + 1), instruction, language, data, expected, workload, approved });
      }
    }
  }
  const controls = JSON.parse(await source('controls.json'));
  for (const workload of workloads.slice(2)) {
    for (const item of controls[workload]) items.push({ ...item, workload, approved: false });
  }
  for (const t of items) t.request = recordRequest(t.instruction, t.data);
  if (approvals.length !== 6 || new Set(approvals.map(t => t.instruction)).size !== 6 ||
      new Set(items.map(t => t.id)).size !== 26 || new Set(items.map(t => t.request)).size !== 26 ||
      items.length !== 26 || plan.repeats !== 2 || plan.uses !== 200 ||
      items.some(t => !t.data || !t.instruction || !['en', 'es', 'ja'].includes(t.language))) {
    throw new Error('Unexpected panel.');
  }
  const blocks = [];
  for (const repeat of [1, 2]) {
    const schedule = repeat === 1 ? items : items.toReversed();
    for (const agent of repeat === 1 ? agents : agents.toReversed()) {
      for (const arm of repeat === 1 ? arms : arms.toReversed()) {
        blocks.push({ agent, repeat, arm, schedule });
      }
    }
  }
  return { plan, planSha256: sha256(raw), items, approvals, blocks };
}

export function checkUsage(row, warmup = false) {
  if (units.some(k => !Number.isSafeInteger(row[k]) || row[k] < 0) || row.extraCost !== 0 ||
      !row.output || !row.input || (warmup && row.cacheRead !== 0) ||
      row.input + row.cacheRead + row.cacheWrite + row.output >= 12288) throw new Error('Unexpected usage.');
}
