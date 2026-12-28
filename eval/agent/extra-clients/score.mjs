import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { matches, readText } from '../../run.mjs';
import { local } from '../collect.mjs';
import { score } from '../score.mjs';
import { protocol } from './run.mjs';

const published = new URL('evidence.json', import.meta.url);

export function verify(study, data) {
  const { hash, rows, tasks, plan } = study;
  assert.deepEqual(Object.keys(data).sort(), ['hash', 'trials']);
  assert.equal(data.hash, hash);
  assert.equal(data.trials.length, 72);
  assert.equal(rows.length, data.trials.length);
  const pairs = new Map();
  for (const [i, trial] of data.trials.entries()) {
    const { agent, arm, repeat, item: { id } } = rows[i];
    const { input, output, status, success, match, tools } = trial;
    assert.deepEqual(trial, { agent, arm, repeat, id, input, output, status, success, match, tools });
    assert.equal(tools, agent === 'opencode' ? 12 : 0);
    assert.equal(typeof success, 'boolean');
    assert.ok(['complete', 'tool', 'length', 'invalid', 'delivery'].includes(status));
    assert.ok(status === 'complete' || !success);
    assert.match(match, /^[0-9a-f]{64}$/);
    const key = agent + '/' + id;
    if (pairs.has(key)) assert.equal(match, pairs.get(key));
    pairs.set(key, match);
    assert.ok([input, output].every(n => Number.isSafeInteger(n) && n > 0));
    assert.ok(output <= 192 && input + output <= 24576);
  }
  const results = [];
  for (const agent of Object.keys(plan.agents)) {
    for (const group of ['all', 'extraction', 'classification', 'en', 'es', 'fr']) {
      const ids = tasks.filter(t => group === 'all' || group === t.language || group === t.workload).map(t => t.id);
      const trials = data.trials.filter(t => agent === t.agent && ids.includes(t.id)).map(t => ({
        ...t, first: t.success, cacheRead: 0, cacheWrite: 0, extraCost: 0,
      }));
      const { repeats, rates, uses } = plan;
      const table = score({ ids, repeats, rates, uses, setup: { baseline: 0, optimized: 0 } }, trials);
      const changes = trials.filter(t => t.arm === 'baseline').map(t => {
        const pair = trials.find(p => p.id === t.id && p.repeat === t.repeat && p.arm === 'optimized');
        return Number(pair.success) - Number(t.success);
      });
      const lost = changes.filter(n => n < 0).length;
      const gained = changes.filter(n => n > 0).length;
      results.push({ agent, group, lost, gained, ...table, meetsTarget: table.meetsTarget && !lost });
    }
  }
  return results;
}

async function record(study) {
  const raw = await readFile(join(local, 'extra-clients.local.jsonl'), 'utf8');
  const lines = raw.trimEnd().split('\n').map(line => JSON.parse(line));
  assert.equal(lines.length, 2 + 2 * study.rows.length);
  assert.deepEqual(lines.shift(), { hash: study.hash });
  assert.deepEqual(lines.pop(), { complete: study.hash });
  const trials = study.rows.map(({ agent, arm, repeat, item }, i) => {
    assert.deepEqual(lines[2 * i], { start: i });
    const trial = lines[2 * i + 1];
    const { status, input, output, tools, match, text } = trial;
    assert.ok(trial.i === i && typeof text === 'string');
    return { agent, arm, repeat, id: item.id, input, output, tools, match, status,
      success: status === 'complete' && matches(text, item.expected) };
  });
  return { hash: study.hash, trials };
}

export async function summary() {
  return verify(await protocol(), JSON.parse(await readText(published)));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = await protocol();
  const action = process.argv[2] ?? 'verify';
  if (action === 'record') {
    const data = await record(study);
    verify(study, data);
    const text = '{\n  "hash": "' + data.hash + '",\n  "trials": [\n    ' +
      data.trials.map(t => JSON.stringify(t)).join(',\n    ') + '\n  ]\n}\n';
    await writeFile(published, text, { flag: 'wx' });
  } else if (action === 'replay') {
    const data = await record(study);
    if (JSON.stringify(data) !== JSON.stringify(JSON.parse(await readText(published)))) {
      throw Error('Public and locally graded observations differ.');
    }
  } else if (action !== 'verify') throw Error('Use verify, record or replay.');
  for (const row of await summary()) {
    const { agent, group, baseline: a, optimized: b, savings, lost, gained } = row;
    const pct = x => x == null ? 'undefined' : (100 * x).toFixed(1) + '%';
    console.log(agent, group, a.attempts, 'passes', a.first, b.first, 'lost/gained', lost, gained,
      'tokens', a.input + a.output, b.input + b.output, 'USD', a.variableCost, b.variableCost,
      'spend change', pct(1 - b.variableCost / a.variableCost), 'per success', pct(savings),
      'rounds', ...row.byRepeat.map(t => pct(t.savings)), row.inconclusive ? 'inconclusive' : '');
  }
}
