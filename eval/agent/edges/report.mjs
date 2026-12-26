import assert from 'node:assert/strict';
import { auditTrial as auditRepair, verify as verifyRepairs } from '../boundary/report.mjs';

// The host matches the approved file and the tool result in the private
// transcript. Public rows retain only timing, work and outcome, never text.
function auditEdge(block, item, row) {
  assert.ok(Object.hasOwn(row, 'edge'));
  if (row.edge === null) return;
  assert.ok(block.arm === 'optimized' && item.file && item.workload === 'code');
  assert.ok(Array.isArray(row.edge) && row.edge.length === 4);
  const [at, probes, hint, adopted] = row.edge;
  const interrupted = row.status === 'unmetered';
  assert.ok(Number.isSafeInteger(at) && at >= 2 && at <= row.charges.length + Number(interrupted));
  assert.ok(Number.isSafeInteger(probes) && probes >= 0 && probes <= 5);
  assert.equal(typeof hint, 'boolean');
  assert.equal(typeof adopted, 'boolean');
  if (hint) assert.ok(probes >= 2);
  // Count local work before a missing charge, without assuming the model
  // observed a hint in that unmetered request.
  if (interrupted) {
    if (at > row.charges.length) assert.equal(hint, false);
    assert.equal(adopted, false);
    return;
  }
  assert.ok(row.tools.some(([tool, turn, ok]) => tool === 'read_file' && ok && turn < at));
  assert.ok(!row.tools.some(([tool, turn]) => tool === 'write_file' && turn < at));
  if (adopted) {
    assert.ok(hint && row.working);
    assert.ok(row.tools.some(([tool, turn, ok]) => tool === 'write_file' && ok && turn >= at));
  }
}

export function auditTrial(plan, block, item, row) {
  const { edge, ...trial } = row;
  const facts = auditRepair(plan, block, item, trial);
  auditEdge(block, item, row);
  return facts;
}

// Probe prices apply once per isolated candidate or original suite. These
// checks never stand in for the before/after runs attached to the delivery.
export function savings({ baseline, optimized }, key, suitePrice = 0, probePrice = 0) {
  const valid = n => Number.isFinite(n) && n >= 0;
  if (!['cost', 'full'].includes(key) || !valid(suitePrice) || !valid(probePrice)) return null;
  function price(arm) {
    if (!arm.passes || arm.unknown || !valid(arm[key])) return null;
    return (arm[key] + suitePrice * (arm.automatic + arm.manual) + probePrice * arm.probes) / arm.passes;
  }
  const before = price(baseline), after = price(optimized);
  if (!valid(before) || !before || !valid(after)) return null;
  const saved = 1 - after / before;
  return Number.isFinite(saved) ? saved : null;
}

export function verify(study, data) {
  // Preserve all receipt, charge, pairing, grading and threshold checks.
  const blocks = data.blocks.map(block => ({ ...block, rows: block.rows.map(({ edge, ...trial }) => trial) }));
  const results = verifyRepairs(study, { ...data, blocks });
  const items = new Map(study.items.map(item => [item.id, item]));
  const reads = [];
  for (const block of data.blocks) {
    for (const row of block.rows) {
      const item = items.get(row.id);
      auditEdge(block, item, row);
      if (row.edge) reads.push({ agent: block.agent, repeat: block.repeat, workload: item.workload, edge: row.edge });
    }
  }
  for (const result of results) {
    const { agent, group, repeat } = result;
    const selected = reads.filter(r => r.agent === agent && (!repeat || r.repeat === repeat) &&
      (group === 'all' || group === r.workload));
    for (const arm of ['baseline', 'optimized']) {
      const counts = result[arm];
      const rows = arm === 'optimized' ? selected : [];
      counts.originalReads = rows.length;
      counts.probes = rows.reduce((sum, r) => sum + r.edge[1], 0);
      counts.hints = rows.filter(r => r.edge[2]).length;
      counts.adopted = rows.filter(r => r.edge[3]).length;
      counts.tests = counts.manual + counts.automatic + counts.probes;
    }
    // A single round with suggestions cannot justify a pooled claim.
    if (!(repeat ? [repeat] : [1, 2]).every(n => selected.some(r => r.repeat === n && r.edge[2]))) {
      result.threshold = result.stretch = false;
    }
  }
  return results;
}

export const moduleText = results => 'globalThis.APE_EDGES = [\n' +
  results.map(r => '  ' + JSON.stringify(r)).join(',\n') + '\n];\n';
