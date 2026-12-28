import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { verify } from '../suite-feedback/report.mjs';
import { summarizeVerified } from '../suite-feedback/summary.mjs';
import { comparison as basic } from '../suite-feedback/views.mjs';
import { protocol, source } from './run.mjs';

const frozen = 'a4e43edeef4d58a9edc5d5fcc58e1c6f0e536a776eb9a81d0f680ef386268f20';
const setups = [['baseline', 'counts'], ['baseline', 'optimized'], ['counts', 'optimized']];

// Count requests with proof at least once. A tool choice, a successful
// source lookup and that source reaching a model call are distinct events.
export function comparison(data, options) {
  const result = basic(data, options);
  const { agent, workload, language, repeat, before = 'baseline', after = 'optimized' } = options;
  const pairs = data.pairs.filter(p => p.agent === agent && (!workload || p.workload === workload) &&
    (!language || p.language === language) && (!repeat || p.repeat === repeat));
  // A missing observation fails delivery, but leaves the code grade unknown.
  result.lostWorking = pairs.filter(p => p[before].executable && !p[after].unknown && !p[after].executable).length;
  for (const [side, arm] of [['before', before], ['after', after]]) {
    result[side].unknownRepairs = pairs.filter(p => p.workload === 'code' && p[arm].unknown).length;
    result[side].unknownSources = pairs.filter(p => p[arm].needsSource && p[arm].unknown).length;
    result[side].documentPasses = pairs.filter(p => p[arm].needsSource && p[arm].pass).length;
    for (const key of ['needsSource', 'sourceReceived', 'readFirst', 'verified']) {
      result[side][key] = pairs.filter(p => p[arm][key]).length;
    }
  }
  return result;
}

export function summarize(study, data) {
  assert.equal(study.planSha256, frozen);
  const scored = verify(study, data);
  const output = summarizeVerified(study, data, scored);
  const items = new Map(study.items.map(t => [t.id, t]));
  for (const { agent, repeat, arm, trials } of data.blocks) {
    for (const { id, tools = [] } of trials) {
      const item = items.get(id);
      const needsSource = item.workload !== 'code' && !item.inline;
      const lastSave = tools.findLastIndex(t => t.tool === 'write_file' && t.ok);
      const pair = output.pairs.find(p => p.agent === agent && p.repeat === repeat && p.id === id);
      const row = pair[arm];
      Object.assign(row, {
        needsSource: Number(needsSource),
        readFirst: Number(needsSource && tools[0]?.tool === 'read_file' && !!tools[0].source),
        sourceReceived: Number(needsSource && tools.some(t => t.source && t.received)),
        verified: Number(lastSave >= 0 && tools.slice(lastSave + 1).some(t => t.tool === 'check' && t.ok && t.received)),
      });
      if (needsSource && row.pass) assert.equal(row.sourceReceived, 1);
      if (item.file && row.pass) assert.ok(row.executable && row.verified);
    }
  }
  // The frozen two-suite scorer checks each workload. Apply the same
  // no-loss and price requirements to the whole mix for the guide alone.
  output.guide = true;
  for (const agent of Object.keys(study.plan.agents)) {
    output.guide &&= scored.guide.qualifies[agent];
    for (const price of ['observed', 'full']) {
      for (const repeat of [1, 2, undefined]) {
        const v = comparison(output, { agent, price, repeat, after: 'counts' });
        output.guide &&= !v.inconclusive && v.savings !== null && v.savings >= 0.3 &&
          !v.lost && v.after.executable >= v.before.executable;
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
  console.log('Guide qualifies', data.guide, 'combined qualifies', data.release);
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
