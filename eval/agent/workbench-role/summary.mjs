import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { verify } from '../suite-feedback/report.mjs';
import { comparison } from '../tool-guide/summary.mjs';
import { protocol, source } from './run.mjs';

export { comparison };
export const setups = [['baseline', 'counts'], ['baseline', 'optimized'], ['counts', 'optimized']];
const frozen = 'a8fe0156d92fee9fda5bccfd1433c29f9bf3c95a132096046964c7c7a04f7540';

function charge(t, item) {
  const sum = field => t.calls.reduce((n, c) => n + c[field], 0);
  const tools = t.tools ?? [];
  // Count successful operations, not the number of sessions with any
  // lookup. Interrupted rows have no verified tool history.
  const checks = tools.filter(a => a.tool === 'check' && Object.hasOwn(a, 'passes'));
  const reads = tools.filter(a => a.ok && a.bytes && ['read_file', 'search'].includes(a.tool));
  const needsSource = item.workload !== 'code' && !item.inline;
  const last = tools.findLastIndex(a => a.tool === 'write_file' && a.ok);
  const verified = last >= 0 && tools.slice(last + 1).some(a => a.tool === 'check' && a.ok && a.received);
  const received = needsSource && tools.some(a => a.source && a.received);
  if (needsSource && t.pass) assert.ok(received);
  if (item.file && t.pass) assert.ok(t.executable && verified);
  const readFirst = needsSource && tools[0]?.tool === 'read_file' && !!tools[0].source;
  return { needsSource: Number(needsSource), sourceReceived: Number(received), verified: Number(verified),
    readFirst: Number(readFirst), firstReceived: Number(readFirst && tools[0].received),
    pass: t.pass === true, executable: t.executable === true, calls: t.calls.length,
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
  assert.equal(actual.verified, expected.after);
  assert.equal(actual.sourceReceived, actual.repairs ? 0 : expected.consulted);
  assert.equal(actual.readFirst, actual.repairs ? 0 : expected.firstReads);
  near(actual.knownCost, expected.variableCost);
  assert.equal(expected.setup, 0);
  near(actual.costPerSuccess, expected.costPerSuccess);
}

function near(left, right) {
  if (left === null || right === null) assert.equal(left, right);
  else assert.ok(Math.abs(left - right) <= 1e-12 * Math.max(1, Math.abs(right)));
}

// Validate the complete evidence before projecting it to anonymous counters.
// Each setup must clear its own workload and overall gates at both prices.
export function summarize(study, data) {
  assert.equal(study.planSha256, frozen);
  const scored = verify(study, data);
  const { rates, uses, agents, workloads } = study.plan;
  const output = { rates, uses, pairs: [], inconclusive: [], role: {}, qualifies: {} };
  for (const agent of Object.keys(agents)) {
    for (const repeat of [1, 2]) {
      const blocks = data.blocks.filter(b => b.agent === agent && b.repeat === repeat);
      for (const item of study.items) {
        const { id, language, workload } = item;
        const row = { agent, repeat, language, workload, id };
        for (const { arm, trials } of blocks) row[arm] = charge(trials.find(t => t.id === id), item);
        output.pairs.push(row);
      }
    }
  }
  assert.equal(output.pairs.length, 96);
  for (const agent of Object.keys(agents)) {
    output.qualifies[agent] = true;
    for (const [before, after] of setups) {
      const report = after === 'counts' ? scored.guide : before === 'counts' ? scored.change : scored;
      let eligible = report.qualifies[agent];
      for (const [band, price] of [['observed', 'observed'], ['cold', 'full']]) {
        const view = options => comparison(output, { agent, before, after, price, ...options });
        for (const workload of workloads) {
          const group = report.results[band][agent][workload];
          if (group.inconclusive) output.inconclusive.push([agent, before, after, price, workload]);
          for (const ref of [group, ...group.byRepeat]) {
            const v = view({ workload, repeat: ref.repeat });
            match(v.before, ref.baseline);
            match(v.after, ref.optimized);
            near(v.savings, ref.savings);
            assert.equal(v.lost, ref.lost);
            assert.equal(v.gained, ref.gained);
            assert.equal(v.inconclusive, ref.inconclusive);
          }
        }
        for (const repeat of [undefined, 1, 2]) {
          const v = view({ repeat });
          eligible &&= !v.inconclusive && v.savings !== null && v.savings >= 0.3 &&
            !v.lost && v.after.executable >= v.before.executable;
        }
      }
      if (after === 'counts') output.role[agent] = eligible;
      else output.qualifies[agent] &&= eligible;
    }
  }
  output.guide = Object.values(output.role).every(Boolean);
  output.release = scored.release && Object.values(output.qualifies).every(Boolean);
  return output;
}

export async function publishedResults() {
  return summarize(await protocol(), JSON.parse(await source('evidence.json')));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = await publishedResults();
  console.log('Short role qualifies', data.guide, 'combined qualifies', data.release);
  for (const agent of ['codex', 'claude']) for (const [before, after] of setups) {
    const options = { agent, before, after };
    const view = comparison(data, options);
    const { before: a, after: b } = view;
    console.log(agent, before, after, 'first passes', a.first, b.first, 'lost / gained', view.lost, view.gained,
      'matched working fixes lost', view.lostWorking, 'known tokens', a.tokens, b.tokens,
      'known USD', a.knownCost, b.knownCost, 'unknown calls', a.unknown, b.unknown,
      'USD per pass', a.costPerSuccess, b.costPerSuccess, 'saved', view.savings,
      'full price', comparison(data, { ...options, price: 'full' }).savings, view.inconclusive ? 'inconclusive' : '');
  }
}
