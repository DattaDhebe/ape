import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { summarizeVerified } from '../suite-feedback/summary.mjs';
import { comparison as basic } from '../suite-feedback/views.mjs';
import { protocol, source } from './run.mjs';
import { verify } from './verify.mjs';

const frozen = '14868e12c6a04b35011da20d8ea72757e7f0f1ae01f5efd61b003fa61d1c92e4';
const contrasts = { guide: ['baseline', 'counts'], main: ['baseline', 'optimized'], change: ['counts', 'optimized'] };

// Reuse the two-suite accounting. A reminder is a unique tool receipt,
// even when later requests carry the same reminder in conversation history.
export function comparison(data, options) {
  const result = basic(data, options);
  const { agent, workload, language, repeat, before = 'baseline', after = 'optimized' } = options;
  const pairs = data.pairs.filter(p => p.agent === agent && (!workload || p.workload === workload) &&
    (!language || p.language === language) && (!repeat || p.repeat === repeat));
  for (const [side, arm] of [['before', before], ['after', after]]) {
    result[side].reminded = pairs.filter(p => p[arm].reminders > 0).length;
    result[side].reminders = pairs.reduce((n, p) => n + p[arm].reminders, 0);
  }
  return result;
}

export function summarize(study, data) {
  assert.equal(study.planSha256, frozen);
  const { results, mixed, reminder, combined } = verify(study, data);
  const output = summarizeVerified(study, data, results);
  assert.equal(output.release, combined);
  for (const { agent, repeat, arm, trials } of data.blocks) {
    for (const { id, tools } of trials) {
      const pair = output.pairs.find(p => p.agent === agent && p.repeat === repeat && p.id === id);
      pair[arm].reminders = tools?.filter(t => t.noteAt != null).length ?? 0;
    }
  }
  for (const check of mixed) {
    const [before, after] = contrasts[check.pair];
    const view = comparison(output, { agent: check.agent, repeat: check.repeat || undefined, before, after,
      price: check.band === 'observed' ? 'observed' : 'full' });
    for (const side of ['before', 'after']) {
      const actual = view[side], expected = check[side];
      for (const key of ['calls', 'tokens', 'attempts', 'unknown', 'reminded', 'reminders', 'costPerSuccess']) {
        assert.equal(actual[key], expected[key], key);
      }
      assert.equal(actual.knownCost, expected.spend);
      assert.equal(actual.executable, expected.working);
      assert.equal(actual.first, expected.passes);
    }
    assert.equal(view.gained, check.gained);
    assert.equal(view.lost, check.lost);
  }
  return { ...output, reminder, combined };
}

export async function publishedResults() {
  return summarize(await protocol(), JSON.parse(await source('evidence.json')));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await publishedResults();
  console.log('Sessions', result.pairs.length * 3, 'reminder qualifies', result.reminder, 'combined qualifies', result.combined);
  for (const agent of ['codex', 'claude']) {
    for (const [before, after] of Object.values(contrasts)) {
      const options = { agent, before, after };
      const view = comparison(result, options);
      const full = comparison(result, { ...options, price: 'full' });
      const { before: a, after: b } = view;
      console.log(agent, before, after, 'passes', a.first, b.first, 'of', a.attempts, 'lost/gained', view.lost, view.gained,
        'known tokens', a.tokens, b.tokens, 'known USD', a.knownCost, b.knownCost, 'unknown', a.unknown, b.unknown,
        'USD per success', a.costPerSuccess, b.costPerSuccess, 'savings', view.savings, 'full', full.savings,
        'reminders', b.reminders, 'sessions reminded', b.reminded, view.inconclusive ? 'inconclusive' : '');
    }
  }
}
