import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { verify } from './report.mjs';
import { protocol, source } from './run.mjs';
import { comparison } from './views.mjs';

const frozen = '9877666d70e6af8e2245d41fc838396fd9001a8ee2afa624d1e5326c01ed7272';
const arms = ['baseline', 'counts', 'optimized'];

function charge(t) {
  const sum = field => t.calls.reduce((n, c) => n + c[field], 0);
  const tools = t.tools ?? [];
  // Count successful operations, not the number of sessions with any
  // lookup. Interrupted rows have no verified tool history.
  const checks = tools.filter(a => a.tool === 'check' && Object.hasOwn(a, 'passes'));
  const reads = tools.filter(a => a.ok && a.bytes && ['read_file', 'search'].includes(a.tool));
  return { pass: t.pass === true, executable: t.executable === true, calls: t.calls.length,
    saved: typeof t.publicPassed === 'boolean', visible: t.publicPassed === true,
    input: sum('input'), output: sum('output'), cacheRead: sum('cacheRead'),
    cacheWrite: sum('cacheWrite'), extraCost: sum('extraCost'),
    modelReads: reads.length, checks: checks.length, extraSuites: checks.filter(a => a.extra).length,
    receivedChecks: checks.filter(a => a.received).length,
    reportBytes: checks.reduce((n, a) => n + a.bytes, 0),
    unknown: t.status === 'unmetered', limit: t.status === 'limit', exit: t.status === 'exit' };
}

function match(actual, expected) {
  for (const key of ['attempts', 'first', 'success', 'input', 'output', 'cacheRead', 'cacheWrite',
    'calls', 'executable', 'checks', 'extraSuites']) assert.equal(actual[key], expected[key], key);
  assert.equal(actual.receivedChecks, expected.delivered);
  assert.equal(actual.unknown, expected.unknownCalls);
  assert.equal(actual.exits, expected.statuses.exit);
  assert.equal(actual.limits, expected.statuses.limit);
  near(actual.knownCost, expected.variableCost);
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
  return summarizeVerified(study, data, verify(study, data));
}

// Both studies share the same three setups in the ledger and scorer.
// Each entry point validates its own frozen protocol and evidence first.
export function summarizeVerified(study, data, report) {
  const { plan } = study;
  const { rates, uses } = plan;
  const output = { rates, uses, pairs: [], qualifies: {}, inconclusive: [] };
  const agents = Object.keys(plan.agents);
  for (const agent of agents) {
    for (const repeat of [1, 2]) {
      const blocks = data.blocks.filter(b => b.agent === agent && b.repeat === repeat);
      for (const item of study.items) {
        const { language, workload } = item;
        const row = { agent, repeat, language, workload, id: item.id };
        for (const arm of arms) {
          const block = blocks.find(b => b.arm === arm);
          row[arm] = charge(block.trials.find(t => t.id === item.id));
        }
        output.pairs.push(row);
      }
    }
  }
  assert.equal(output.pairs.length, 60);
  // Reconcile every view with the original cost and accuracy calculation.
  for (const agent of agents) {
    let overall = true;
    for (const [scores, before, after] of [[report, 'baseline', 'optimized'],
      [report.guide, 'baseline', 'counts'], [report.change, 'counts', 'optimized']]) {
      for (const [band, price] of [['observed', 'observed'], ['cold', 'full']]) {
        if (after === 'optimized') {
          for (const repeat of [undefined, 1, 2]) {
            const v = comparison(output, { agent, before, after, repeat, price });
            overall &&= !v.interrupted && v.savings != null && v.savings >= 0.3 &&
              !v.lost && v.after.executable >= v.before.executable;
          }
        }
        for (const workload of plan.workloads) {
          const group = scores.results[band][agent][workload];
          if (group.inconclusive) output.inconclusive.push([agent, before, after, price, workload]);
          for (const ref of [group, ...group.byRepeat]) {
            const v = comparison(output, { agent, before, after, workload, repeat: ref.repeat, price });
            match(v.before, ref.baseline);
            match(v.after, ref.optimized);
            near(v.savings, ref.savings);
            assert.equal(v.lost, ref.lost);
            assert.equal(v.gained, ref.gained);
            assert.equal(v.inconclusive, ref.inconclusive);
          }
        }
      }
    }
    output.qualifies[agent] = overall && report.qualifies[agent] && report.change.qualifies[agent];
  }
  output.release = report.release && Object.values(output.qualifies).every(Boolean);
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
    for (const workload of [undefined, 'code', 'extraction', 'classification', 'writing']) {
      for (const repeat of [undefined, 1, 2]) {
        const view = comparison(data, { agent, workload, repeat });
        const full = comparison(data, { agent, workload, repeat, price: 'full' });
        const { before: a, after: b } = view;
        const fmt = n => n == null ? 'undefined' : (n * 100).toFixed(1) + '%';
        console.log(agent, workload ?? 'all', repeat ?? 'pooled', 'passes', a.first, b.first, 'of', a.attempts,
          'lost/gained', view.lost, view.gained, 'known tokens', a.tokens, b.tokens, 'unknown', a.unknown, b.unknown,
          'cost per pass', a.costPerSuccess, b.costPerSuccess, 'saved', fmt(view.savings), 'full', fmt(full.savings),
          view.inconclusive ? 'inconclusive' : '');
      }
    }
  }
}
