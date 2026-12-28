import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { score } from '../score.mjs';
import { agents, tasks } from '../constrained/run.mjs';
import { protocol, source, languages, limit, retryable, readBlock } from './run.mjs';

const keys = ['input', 'cacheRead', 'cacheWrite', 'output', 'extraCost'];
const exact = (value, names) => assert.deepEqual(Object.keys(value).sort(), names.split(' ').sort());
const count = (sample, fn) => sample.filter(fn).length;

export function validate(study, data) {
  assert.ok(Array.isArray(data) && data.length === study.blocks.length);
  const rows = [];
  for (const [i, block] of study.blocks.entries()) {
    const { agent, arm, repeat, schedule } = block;
    const { trials, ...header } = data[i];
    assert.deepEqual(header, { hash: study.hash, agent, arm, repeat });
    assert.ok(Array.isArray(trials) && trials.length === schedule.length);
    for (const [j, trial] of trials.entries()) {
      const { calls, ...item } = trial;
      const { id, language, task } = schedule[j];
      assert.deepEqual(item, { id, language, task });
      assert.ok(Array.isArray(calls) && calls.length && calls.length <= 2);
      for (const [n, call] of calls.entries()) {
        exact(call, 'status format pass charge');
        const { status, format, pass, charge } = call;
        assert.ok(['complete', 'limit', 'invalid', 'exit'].includes(status));
        assert.ok(['none', 'plain', 'bold', 'ticks', 'fence'].includes(format));
        assert.equal(typeof pass, 'boolean');
        assert.ok(status === 'complete' || format === 'none');
        assert.ok(!pass || format !== 'none');
        if (n === 1 && status === 'complete') assert.equal(format, 'plain');
        exact(charge, keys.join(' '));
        assert.ok(keys.every(k => Number.isSafeInteger(charge[k]) && charge[k] >= 0));
        const { input, cacheRead, cacheWrite, output, extraCost } = charge;
        const cap = (study.limit ?? limit)(arm, n === 1);
        assert.ok(extraCost === 0 && output > 0 && output <= cap && input + cacheRead > 0 &&
          input + cacheRead + cacheWrite + output < study.plan.context);
        if (output === cap) assert.equal(status, 'limit');
      }
      assert.equal(calls.length, retryable(calls[0]) ? 2 : 1);
      rows.push({ agent, arm, repeat, task, language, id: language + '/' + id, calls });
    }
  }
  return rows;
}

function priceGroup(plan, rows) {
  const { rates, repeats, uses } = plan;
  const ids = [...new Set(rows.map(r => r.id))];
  const records = rows.map(({ calls, ...row }) => ({
    ...row, first: calls[0].pass, success: calls.at(-1).pass,
    ...Object.fromEntries(keys.map(k => [k, calls.reduce((sum, call) => sum + call.charge[k], 0)])),
  }));
  const compute = rates => score({ ids, rates, uses, repeats, setup: { baseline: 0, optimized: 0 } }, records);
  const discounted = compute(rates);
  const full = compute({ ...rates, cacheRead: rates.input, cacheWrite: rates.input });
  const pairs = records.filter(a => a.arm === 'baseline').map(a =>
    [a, records.find(b => b.arm === 'optimized' && b.id === a.id && b.repeat === a.repeat)]);
  const groups = [0, 1, 2].map(repeat => {
    const subset = pairs.filter(([a]) => !repeat || repeat === a.repeat);
    const view = report => repeat ? report.byRepeat[repeat - 1] : report;
    const discountedView = view(discounted), fullView = view(full);
    const side = arm => {
      const sample = rows.filter(r => r.arm === arm && (!repeat || repeat === r.repeat));
      const { attempts, first, success, input, cacheRead, cacheWrite, output, variableCost, costPerSuccess } = discountedView[arm];
      const retries = sample.flatMap(t => t.calls.slice(1));
      const sum = (calls, rate) => calls.reduce((s, c) => s + keys.slice(0, 4).reduce((v, k) =>
        v + c.charge[k] * rate[k], 0) / 1e6 + c.charge.extraCost, 0);
      const starts = sample.map(t => t.calls[0]);
      const plain = count(starts, c => c.format !== 'none' && !c.pass);
      const failedRetries = count(retries, c => !c.pass);
      const recovered = retries.length - failedRetries;
      assert.equal(first + recovered, success);
      assert.equal(plain + failedRetries + count(starts, c => c.status === 'exit'), attempts - success);
      return { attempts, first, success, firstWrongValue: plain, limited: count(starts, c => c.status === 'limit'),
        retries: retries.length, recovered, calls: attempts + retries.length,
        retryWrongValue: count(retries, c => c.format !== 'none' && !c.pass),
        exits: count([...starts, ...retries], c => c.status === 'exit'),
        input, cacheRead, cacheWrite, output, tokens: input + cacheRead + cacheWrite + output,
        firstOutput: starts.reduce((n, c) => n + c.charge.output, 0),
        retryTokens: retries.reduce((s, c) => s + keys.slice(0, 4).reduce((v, k) => v + c.charge[k], 0), 0),
        retrySpend: sum(retries, rates), spend: variableCost, perSuccess: costPerSuccess,
        fullRetrySpend: sum(retries, full.rates), fullSpend: fullView[arm].variableCost, fullPerSuccess: fullView[arm].costPerSuccess };
    };
    return { repeat, baseline: side('baseline'), optimized: side('optimized'),
      firstLost: count(subset, ([a, b]) => a.first && !b.first), firstGained: count(subset, ([a, b]) => !a.first && b.first),
      lost: count(subset, ([a, b]) => a.success && !b.success), gained: count(subset, ([a, b]) => !a.success && b.success),
      savings: discountedView.savings, fullSavings: fullView.savings };
  });
  const meets = level => groups.every(r => r.firstLost === 0 && r.lost === 0 &&
    r.savings !== null && r.fullSavings !== null && r.savings >= level && r.fullSavings >= level);
  return groups.map(row => ({ ...row, inconclusive: discounted.inconclusive || full.inconclusive,
    target: meets(0.30), stretch: meets(0.50) }));
}

export function summarize(study, data) {
  const rows = validate(study, data);
  const result = [];
  for (const agent of agents) for (const task of ['all', ...tasks]) for (const language of ['all', ...languages]) {
    const sample = rows.filter(r => r.agent === agent && (task === 'all' || r.task === task) &&
      (language === 'all' || r.language === language));
    for (const group of priceGroup(study.plan, sample)) result.push({ agent, task, language, ...group });
  }
  return result;
}

export async function published() {
  return summarize(await protocol(), JSON.parse(await source('evidence.json')));
}

export function csv(rows) {
  const flat = rows.map(({ baseline, optimized, ...meta }) => {
    const row = { ...meta };
    for (const [name, arm] of Object.entries({ baseline, optimized })) {
      for (const [key, value] of Object.entries(arm)) row[name + '_' + key] = value;
    }
    return row;
  });
  return [Object.keys(flat[0]), ...flat.map(Object.values)].map(record => record.join(',')).join('\n') + '\n';
}

async function main(action) {
  assert.ok(['verify', 'record', 'replay'].includes(action));
  if (action !== 'verify') {
    const study = await protocol();
    const ledger = await Promise.all(study.blocks.map(block => readBlock(study, block)));
    summarize(study, ledger);
    if (action === 'record') {
      const text = ledger.map(({ trials, ...meta }) => '  ' + JSON.stringify(meta).slice(0, -1) +
        ',"trials":[\n    ' + trials.map(t => JSON.stringify(t)).join(',\n    ') + '\n  ]}');
      await writeFile(new URL('evidence.json', import.meta.url), '[\n' + text.join(',\n') + '\n]\n', { flag: 'wx' });
    } else assert.deepEqual(ledger, JSON.parse(await source('evidence.json')));
  }
  const rows = await published();
  console.table(rows.filter(r => r.language === 'all' && !r.repeat).map(r => {
    const side = s => [s.first, s.success, s.attempts, s.calls, s.tokens].join('/');
    return { agent: r.agent, task: r.task, baseline: side(r.baseline), optimized: side(r.optimized),
      savings: r.savings, full: r.fullSavings, lost: r.lost };
  }));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await main(process.argv[2] ?? 'verify');
}
