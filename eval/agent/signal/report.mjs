import assert from 'node:assert/strict';
import { caseNote } from '../../../profiles/check-changes.mjs';
import { approvedCases } from '../changes/cases.mjs';
import { blind } from '../report.mjs';
import { record as grade, verify as validate } from '../two-checks/account.mjs';

// Project only the size of the note out of the counts-only validator.
// The public record, report totals and provider charges keep it in full.
export function inspect(item, trial, arm) {
  let bytes = 0;
  if (trial.status === 'unmetered') return { trial, bytes, read: false, seen: false, timely: false };
  const saved = trial.tools.find(a => a.tool === 'write_file' && a.ok);
  const first = trial.tools.find(a => a.via === 'read');
  const total = item.report === 'focus' ? 8 : 57;
  const tools = trial.tools.map(a => {
    if (!Object.hasOwn(a, 'via')) {
      assert.ok(!Object.hasOwn(a, 'publicPasses'));
      return a;
    }
    assert.ok(item.file && (a.via === 'read' || a.via === 'save'));
    const { publicPasses, ...copy } = a;
    assert.ok(typeof publicPasses === 'string' && /^[01]{2}$/.test(publicPasses));
    const failed = publicPasses.split('0').length - 1;
    assert.equal(copy.passes, total - failed);
    if (a.via === 'read') {
      assert.equal(publicPasses, '01');
      if (arm === 'optimized') {
        const counts = { total, failed, passed: total - failed, skipped: 0, cancelled: 0, todo: 0 };
        const note = caseNote(approvedCases(item.publicTests), undefined, { counts, publicPasses });
        assert.ok(note && Number.isSafeInteger(copy.bytes));
        bytes = Buffer.byteLength(note);
        copy.bytes -= bytes;
      }
    }
    return copy;
  });
  const seen = !!first?.received;
  return { trial: { ...trial, tools }, bytes, read: !!first, seen,
    timely: !!(seen && saved && first.receivedAt <= saved.at) };
}

function subset(study, blocks, treatment, scored) {
  assert.equal(blocks.length, study.blocks.length);
  const indices = study.blocks.flatMap(({ arm }, i) => arm === 'baseline' || arm === treatment ? [i] : []);
  const items = new Map(study.items.map(t => [t.id, t]));
  const selected = indices.map(i => {
    const block = blocks[i], { arm } = study.blocks[i];
    if (scored) assert.equal(block.arm, arm);
    return { ...block, ...(scored && arm === 'counts' ? { arm: 'optimized' } : {}),
      trials: block.trials.map(t => inspect(items.get(t.id), t, arm).trial) };
  });
  const paired = { ...study, blocks: indices.map(i => {
    const b = study.blocks[i];
    return b.arm === 'counts' ? { ...b, arm: 'optimized' } : b;
  }) };
  return { indices, selected, paired };
}

// Review each unique answer once. Pairwise validations must see exactly the
// votes for their own distinct answers in the same blinded order.
export async function record(study, runs, panel) {
  const blocks = Array(study.blocks.length);
  for (const treatment of ['counts', 'optimized']) {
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
        }
        if (treatment === 'optimized') {
          const absent = group.byRepeat.filter(r => !r.optimized.beforeEdit);
          if (absent.length) for (const r of [group, ...absent]) {
            r.inconclusive = true;
            r.meetsTarget = false;
            r.reasons.push('No early example received before an edit in a repeat.');
          }
        }
      }
      report.qualifies[agent] = Object.values(report.results).every(band => Object.values(band[agent])
        .every(g => g.meetsTarget && !g.inconclusive && g.byRepeat.every(r => r.meetsTarget && !r.inconclusive)));
    }
    return report;
  }
  return { counts: pair('counts'), early: pair('optimized') };
}
