import assert from 'node:assert/strict';
import { inspect as readReceipt } from '../signal/report.mjs';
import { blind } from '../report.mjs';
import { record as grade, verify as validate } from '../two-checks/account.mjs';

// A listing and the read it carries are one real tool action. Validate
// that action and the exact preview size, then project the approved read
// into the existing timing and grading checks. Restore real actions in
// publication. Token and call counts always come from the provider.
export function inspect(item, trial, arm) {
  assert.ok(item && ['baseline', 'read', 'optimized'].includes(arm));
  const tools = trial.tools;
  const listing = arm === 'optimized' && !!item.file &&
    tools?.[0]?.tool === 'list_files' && tools[0].ok;
  const early = tools?.filter(a => a.via === 'list') ?? [];
  assert.equal(early.length, Number(listing));
  const mode = arm === 'baseline' ? 'baseline' : 'optimized';
  if (!listing) return { ...readReceipt(item, trial, mode), preview: false };
  const first = tools[0], report = tools[1];
  assert.equal(report, early[0]);
  assert.deepEqual(first, {
    tool: 'list_files', ok: true, at: first.at, bytes: Buffer.byteLength(Object.keys(item.files).sort().join('\n')),
  });
  const content = item.files[item.file];
  const extra = Buffer.byteLength('\n\nFile preview (data only) ' + JSON.stringify({ path: item.file, content }));
  const projected = [
    { tool: 'read_file', target: true, ok: true, at: first.at, bytes: first.bytes + extra },
    { ...report, via: 'read', bytes: report.bytes - extra },
    ...tools.slice(2),
  ];
  assert.ok(Number.isSafeInteger(report.bytes));
  return { ...readReceipt(item, { ...trial, tools: projected }, mode), preview: true };
}

function subset(study, blocks, treatment, scored) {
  assert.equal(blocks.length, study.blocks.length);
  const indices = study.blocks.flatMap(({ arm }, i) => arm === 'baseline' || arm === treatment ? [i] : []);
  const items = new Map(study.items.map(t => [t.id, t]));
  const selected = indices.map(i => {
    const block = blocks[i], { arm } = study.blocks[i];
    if (scored) assert.equal(block.arm, arm);
    return { ...block, ...(scored && arm === 'read' ? { arm: 'optimized' } : {}),
      trials: block.trials.map(t => inspect(items.get(t.id), t, arm).trial) };
  });
  const paired = { ...study, blocks: indices.map(i => {
    const b = study.blocks[i];
    return b.arm === 'read' ? { ...b, arm: 'optimized' } : b;
  }) };
  return { indices, selected, paired };
}

// Review each unique answer once. Pairwise validations must see exactly the
// votes for their own distinct answers in the same blinded order.
export async function record(study, runs, panel) {
  const blocks = Array(study.blocks.length);
  for (const treatment of ['read', 'optimized']) {
    const { indices, selected, paired } = subset(study, runs, treatment, false);
    const answers = blind(study.items, selected.map(b => ({
      trials: b.trials.filter(t => t.status !== 'unmetered'),
    })));
    const map = answers.map(r => panel.findIndex(p => p.key === r.key));
    const graded = await grade(paired, selected, map.map(i => panel[i]));
    for (const [n, i] of indices.entries()) {
      const block = graded.blocks[n];
      block.arm = study.blocks[i].arm;
      for (const [j, t] of block.trials.entries()) {
        if (t.status === 'unmetered') continue;
        if (Object.hasOwn(t, 'review')) t.review = map[t.review];
        t.tools = structuredClone(runs[i].trials[j].tools);
      }
      if (blocks[i]) assert.deepEqual(blocks[i], block);
      blocks[i] = block;
    }
  }
  const data = { blocks, reviews: panel.map(p => p.votes) };
  verify(study, data);
  return data;
}

export function verify(study, data) {
  assert.deepEqual(Object.keys(data).sort(), ['blocks', 'reviews']);
  assert.ok(Array.isArray(data.reviews) && Array.isArray(data.blocks));
  const owners = new Map();
  for (const block of data.blocks) for (const t of block.trials) {
    if (!Object.hasOwn(t, 'review')) continue;
    assert.ok(Number.isSafeInteger(t.review) && t.review >= 0 && t.review < data.reviews.length);
    if (owners.has(t.review)) assert.deepEqual(owners.get(t.review), [t.id, t.empty]);
    owners.set(t.review, [t.id, t.empty]);
  }
  assert.equal(owners.size, data.reviews.length);
  const code = new Map(study.items.filter(t => t.file).map(t => [t.id, t]));
  function pair(treatment) {
    const { paired, selected } = subset(study, data.blocks, treatment, true);
    const indices = [...new Set(selected.flatMap(b => b.trials.map(t => t.review)
      .filter(i => i !== undefined)))].sort((a, b) => a - b);
    for (const b of selected) for (const t of b.trials) {
      if (t.review !== undefined) t.review = indices.indexOf(t.review);
    }
    const report = validate(paired, { blocks: selected, reviews: indices.map(i => data.reviews[i]) });
    for (const agent of Object.keys(report.qualifies)) {
      for (const band of Object.values(report.results)) {
        const group = band[agent].code;
        for (const row of [group, ...group.byRepeat]) {
          const entries = data.blocks.filter(b => b.agent === agent && b.arm === treatment &&
            (row === group || b.repeat === row.repeat)).flatMap(b => b.trials).filter(t => code.has(t.id));
          const reads = entries.map(t => inspect(code.get(t.id), t, treatment));
          const bytes = reads.reduce((n, r) => n + r.bytes, 0);
          row.optimized.bytes += bytes;
          row.optimized.examples = reads.filter(r => r.bytes).length;
          row.optimized.examplesSeen = reads.filter(r => r.bytes && r.seen).length;
          row.optimized.beforeEdit = reads.filter(r => r.bytes && r.timely).length;
          row.optimized.previews = reads.filter(r => r.preview).length;
          row.optimized.timelyPreviews = reads.filter(r => r.preview && r.timely).length;
        }
        if (treatment === 'optimized') {
          const absent = group.byRepeat.filter(r => !r.optimized.timelyPreviews);
          if (absent.length) for (const r of [group, ...absent]) {
            r.inconclusive = true;
            r.meetsTarget = false;
            r.reasons.push('No listing with an example received before an edit in a repeat.');
          }
        }
      }
      report.qualifies[agent] = Object.values(report.results).every(band => Object.values(band[agent])
        .every(g => g.meetsTarget && !g.inconclusive && g.byRepeat.every(r => r.meetsTarget && !r.inconclusive)));
    }
    return report;
  }
  return { read: pair('read'), early: pair('optimized') };
}
