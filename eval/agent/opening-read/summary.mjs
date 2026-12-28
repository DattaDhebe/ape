import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { decision } from './decision.mjs';
import { select } from './dispatch.mjs';
import { protocol, source } from './run.mjs';
import { comparison } from './views.mjs';

const frozen = '7e40507273456040202b1b504f8e7e2ed7803fd3e4da7d8196f3f70399e42d47';
const arms = ['baseline', 'counts', 'optimized'];

function charge(t) {
  const sum = field => t.calls.reduce((n, c) => n + c[field], 0);
  const tools = t.tools ?? [];
  // Count successful operations, not the number of sessions with any
  // lookup. Interrupted rows have no verified tool history.
  const reads = tools.filter(a => a.ok && a.bytes && ['read_file', 'search'].includes(a.tool));
  return { pass: t.pass === true, executable: t.executable === true, calls: t.calls.length,
    saved: typeof t.publicPassed === 'boolean', visible: t.publicPassed === true,
    input: sum('input'), output: sum('output'), cacheRead: sum('cacheRead'),
    cacheWrite: sum('cacheWrite'), extraCost: sum('extraCost'),
    hostReads: reads.filter(a => a.at === 0).length, modelReads: reads.filter(a => a.at > 0).length,
    firstReceipts: reads.filter(a => a.at === 0 && a.received && a.receivedAt === 1).length,
    unknown: t.status === 'unmetered', limit: t.status === 'limit', exit: t.status === 'exit' };
}

function match(actual, expected) {
  for (const key of ['attempts', 'first', 'success', 'input', 'output', 'cacheRead', 'cacheWrite',
    'calls', 'executable', 'hostReads']) assert.equal(actual[key], expected[key], key);
  assert.equal(actual.unknown, expected.unknownCalls);
  assert.equal(actual.exits, expected.statuses.exit);
  assert.equal(actual.limits, expected.statuses.limit);
  assert.equal(actual.knownCost, expected.variableCost);
  assert.equal(expected.setup, 0);
  near(actual.costPerSuccess, expected.costPerSuccess);
}

function near(left, right) {
  if (left === null || right === null) assert.equal(left, right);
  else assert.ok(Math.abs(left - right) <= 1e-12 * Math.max(1, Math.abs(right)));
}

// Only verified, complete schedules can produce a display. No names, project
// paths, source text, tool arguments, responses or private votes are exported.
export function summarize(study, data) {
  assert.equal(study.planSha256, frozen);
  const report = decision(study, data);
  const { plan } = study;
  const { rates, uses } = plan;
  const { qualifies, coverage, receipts, release } = report;
  const output = { rates, uses, qualifies, coverage, receipts, release, pairs: [] };
  const agents = Object.keys(plan.agents);
  for (const agent of agents) {
    for (const repeat of [1, 2]) {
      const blocks = data.blocks.filter(b => b.agent === agent && b.repeat === repeat);
      for (const item of study.items) {
        const { language, workload } = item;
        const row = { agent, repeat, language, workload, selected: !!select(item.request, item.files) };
        for (const arm of arms) {
          const block = blocks.find(b => b.arm === arm);
          row[arm] = charge(block.trials.find(t => t.id === item.id));
        }
        output.pairs.push(row);
      }
    }
  }
  assert.equal(output.pairs.length, 48);
  // Reconcile every view with the original cost and accuracy calculation.
  for (const agent of agents) {
    const pooled = comparison(output, { agent });
    assert.equal(pooled.after.firstReceipts, receipts[agent].confirmed);
    assert.equal(pooled.selected, receipts[agent].expected);
    for (const [scores, before, after] of [[report, 'baseline', 'optimized'],
      [report.guide, 'baseline', 'counts'], [report.change, 'counts', 'optimized']]) {
      for (const [band, price] of [['observed', 'observed'], ['cold', 'full']]) {
        for (const workload of plan.workloads) {
          const group = scores.results[band][agent][workload];
          for (const ref of [group, ...group.byRepeat]) {
            const v = comparison(output, { agent, before, after, workload, repeat: ref.repeat, price });
            match(v.before, ref.baseline);
            match(v.after, ref.optimized);
            near(v.savings, ref.savings);
            assert.equal(v.lost, ref.lost);
            assert.equal(v.gained, ref.gained);
            if (v.interrupted || v.undefinedPrice) assert.ok(ref.inconclusive);
          }
        }
      }
    }
  }
  return output;
}

export async function publishedResults() {
  return summarize(await protocol(), JSON.parse(await source('evidence.json')));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = await publishedResults();
  console.log('Matched sessions', data.pairs.length * 3, 'release', data.release, data.qualifies);
  console.log('Full input reprices the same calls. All costs are estimates.');
  for (const agent of ['codex', 'claude']) {
    for (const workload of [undefined, ...Object.keys(data.coverage)]) {
      for (const repeat of [undefined, 1, 2]) {
        const view = comparison(data, { agent, workload, repeat });
        const full = comparison(data, { agent, workload, repeat, price: 'full' });
        const { before: a, after: b } = view;
        const fmt = n => n == null ? 'undefined' : (n * 100).toFixed(1) + '%';
        console.log(agent, workload ?? 'all', repeat ?? 'pooled', 'passes', a.first, b.first, 'of', a.attempts,
          'lost/gained', view.lost, view.gained, 'known tokens', a.tokens, b.tokens, 'unknown', a.unknown, b.unknown,
          'cost per pass', a.costPerSuccess, b.costPerSuccess, 'saved', fmt(view.savings), 'full', fmt(full.savings),
          view.interrupted || view.undefinedPrice ? 'inconclusive' : '');
      }
    }
  }
}
