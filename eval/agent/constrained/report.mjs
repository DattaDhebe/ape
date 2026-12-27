import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { score } from '../score.mjs';
import { local } from '../collect.mjs';
import { agents, blockData, languages, protocol, source, tasks } from './run.mjs';

const fields = (obj, keys) => assert.deepEqual(Object.keys(obj).sort(), keys.split(' ').sort());
const prices = ['discounted', 'full'];
const arms = ['baseline', 'optimized'];
const statuses = ['complete', 'limit', 'invalid', 'exit'];
const charges = ['input', 'output', 'cacheRead', 'cacheWrite', 'extraCost'];
const count = (rows, test) => rows.filter(test).length;
const rounded = n => Number(n.toFixed(10));

// Validate the public ledger as a whole, before selecting a study slice.
// Its pass bits come from a separate private replay against the answer key.
export function validate(study, blocks) {
  assert.ok(Array.isArray(blocks) && blocks.length === study.blocks.length);
  for (const [index, block] of blocks.entries()) {
    const { agent, arm, repeat, schedule } = study.blocks[index];
    const { trials, ...header } = block;
    assert.deepEqual(header, { hash: study.hash, agent, arm, repeat });
    assert.ok(Array.isArray(trials) && trials.length === schedule.length);
    for (const [i, t] of trials.entries()) {
      fields(t, 'language task id status charge pass');
      const { language, task, id } = schedule[i];
      assert.deepEqual([t.language, t.task, t.id], [language, task, id]);
      assert.ok(statuses.includes(t.status) && typeof t.pass === 'boolean');
      assert.ok(!t.pass || t.status === 'complete');
      fields(t.charge, charges.join(' '));
      assert.ok(charges.every(k => Number.isSafeInteger(t.charge[k]) && t.charge[k] >= 0));
      const { input, output, cacheRead, cacheWrite, extraCost } = t.charge;
      assert.ok(extraCost === 0 && output > 0 && output <= study.plan.output &&
        input + cacheRead > 0 && input + cacheRead + cacheWrite + output < study.plan.context);
      if (output === study.plan.output) assert.equal(t.status, 'limit');
    }
  }
}

export const perSuccess = (arm, price) => arm.passes ? arm[price] / arm.passes : null;
export function saving(row, price) {
  const a = perSuccess(row.baseline, price), b = perSuccess(row.optimized, price);
  return a && b !== null ? 1 - b / a : null;
}

function group(plan, records, language, task, agent) {
  const { rates, uses, repeats } = plan;
  const ids = [...new Set(records.map(r => r.id))];
  assert.equal(ids.length, 5);
  const calculate = rates => score({ rates, uses, repeats, ids, setup: { baseline: 0, optimized: 0 } }, records);
  const observed = calculate(rates);
  const full = calculate({ ...rates, cacheRead: rates.input, cacheWrite: rates.input });
  const rows = [0, 1, 2].map(repeat => {
    const view = report => repeat ? report.byRepeat[repeat - 1] : report;
    const select = arm => records.filter(t => t.arm === arm && (!repeat || t.repeat === repeat));
    const outcomes = select('baseline').map(a => {
      const b = select('optimized').find(x => x.repeat === a.repeat && x.id === a.id);
      return Number(b.first) - Number(a.first);
    });
    const row = { language, agent, task, repeat, lost: count(outcomes, n => n < 0), gained: count(outcomes, n => n > 0) };
    for (const arm of arms) {
      const runs = select(arm);
      const { attempts, first: passes, input, cacheRead, cacheWrite, output, variableCost } = view(observed)[arm];
      const tally = status => count(runs, r => r.status === status);
      assert.equal(passes, count(runs, t => t.success));
      row[arm] = { attempts, passes, input, cacheRead, cacheWrite, output, tokens: input + cacheRead + cacheWrite + output,
        discounted: rounded(variableCost), full: rounded(view(full)[arm].variableCost),
        limit: count(runs, t => t.output === plan.output),
        incomplete: count(runs, t => t.status === 'limit' && t.output < plan.output),
        invalid: tally('invalid'), exit: tally('exit') };
    }
    assert.equal(row.optimized.passes - row.baseline.passes, row.gained - row.lost);
    for (const price of prices) {
      const reference = view(price === 'full' ? full : observed).savings;
      const savings = saving(row, price);
      if (reference === null) assert.equal(savings, null);
      else assert.ok(Math.abs(savings - reference) < 1e-9);
    }
    return row;
  });
  const meets = level => rows.every(row => !row.lost &&
    prices.every(price => (saving(row, price) ?? -Infinity) >= level - 1e-12));
  return rows.map(row => ({ ...row, target: meets(0.30), stretch: meets(0.50) }));
}

export function summarize(study, data) {
  validate(study, data);
  const rows = [];
  for (const agent of agents) {
    const all = data.filter(b => b.agent === agent).flatMap(({ arm, repeat, trials }) =>
      trials.map(({ id, language, task, status, pass, charge }) =>
        ({ id, arm, repeat, language, task, status, first: pass, success: pass, ...charge })));
    for (const task of tasks) for (const lang of languages) {
      const selected = all.filter(r => r.language === lang && r.task === task);
      rows.push(...group(study.plan, selected, lang, task, agent));
    }
  }
  return rows;
}

export function csv(rows) {
  const data = [];
  for (const r of rows) for (const price of prices) {
    const row = { agent: r.agent, task: r.task, language: r.language, repeat: r.repeat || 'both', price };
    for (const key of arms) {
      const arm = r[key];
      const { discounted, full, ...statistics } = arm;
      const per = perSuccess(arm, price);
      for (const [col, value] of Object.entries({ ...statistics, first_accuracy_pct: 100 * arm.passes / arm.attempts,
        eventual_passes: arm.passes, estimated_usd: arm[price], per_success_usd: per === null ? '' : rounded(per) })) {
        row[key + '_' + col] = value;
      }
    }
    const s = saving(r, price);
    data.push({ ...row, lost: r.lost, gained: r.gained, savings_pct: s === null ? '' : rounded(s * 100),
      target: Number(r.target), stretch: Number(r.stretch) });
  }
  const columns = Object.keys(data[0]);
  return [columns, ...data.map(Object.values)].map(values => {
    assert.ok(values.length === columns.length && values.every(v =>
      Number.isFinite(v) || typeof v === 'string' && /^[a-zA-Z_-]*$/.test(v)));
    return values.join(',');
  }).join('\n') + '\n';
}

export async function published() {
  const study = await protocol();
  return summarize(study, JSON.parse(await source('evidence.json')));
}

async function main(action) {
  if (action === 'verify') {
    const rows = await published();
    console.log(rows.length, 'agent, language, task and round summaries verified.');
    return;
  }
  if (!['export', 'replay'].includes(action)) throw Error('Use verify, export or replay.');
  const study = await protocol();
  const data = await Promise.all(study.blocks.map(b => blockData(study, b)));
  const rows = summarize(study, data);
  if (action === 'replay') assert.deepEqual(data, JSON.parse(await source('evidence.json')));
  else {
    const body = data.map(({ trials, ...meta }) => '  ' + JSON.stringify(meta).slice(0, -1) +
      ',"trials":[\n    ' + trials.map(t => JSON.stringify(t)).join(',\n    ') + '\n  ]}');
    const text = '[\n' + body.join(',\n') + '\n]\n';
    assert.deepEqual(JSON.parse(text), data);
    await writeFile(join(local, 'constrained-evidence.json'), text, { flag: 'wx', mode: 0o600 });
  }
  console.log(rows.length, 'verified summaries from', data.length, 'blocks.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.argv[2] ?? 'verify');
}
