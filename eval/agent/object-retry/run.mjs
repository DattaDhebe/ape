import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { acceptJSON } from '../../../profiles/accept.mjs';
import { oneObject } from '../../../profiles/installed-json.mjs';
import { readText, sha256 } from '../../run.mjs';
import { protocol, source } from '../installed/protocol.mjs';
import { readTask } from '../installed/run.mjs';
import { verify, units } from '../installed/verify.mjs';
import { assess } from '../report.mjs';
import { score } from '../score.mjs';

const file = new URL('observations.json', import.meta.url);
const ledger = 'd19d864f6b92343b6eecd82c0267ed852f61f2d1ed2537191b2cf37e460b9188';
const checker = '3e0c0ebb8b86de44c32bc1c3c819ef41c5268365a1d20e3fd719ae6e50e87c75';
const decisions = 'b12ff0f4772550baf41fe2f8c7ce4e053d2b81401400f4d4ddabfbbd6b2dabb1';
function check(ok) {
  if (!ok) throw Error('Inconsistent object retry evidence.');
}

async function inputs() {
  const study = await protocol();
  const raw = await source('results.json');
  check(sha256(raw) === ledger && sha256(await source('../../../profiles/accept.mjs')) === checker);
  const data = JSON.parse(raw);
  const original = verify(study, data).results;
  return { study, data, original };
}

// Private audit only. Recheck all 167 receipts. For the 107 extraction
// calls, score the entire reply as well as any unwrapped body. Only publish
// the decisions that the existing ledger doesn't already provide.
async function observe({ study, data }) {
  const additional = [];
  for (const [i, block] of study.blocks.entries()) {
    for (const [j, task] of block.schedule.entries()) {
      const calls = await readTask(study, block, task);
      const row = data.blocks[i].trials[j];
      check(calls.length === row.calls.length);
      for (const [k, call] of calls.entries()) {
        const c = row.calls[k];
        check(units.every(u => c[u] === call[u]));
        if (task.workload !== 'extraction') continue;
        const object = oneObject(call.answer);
        check(object === c.object && (object && (await assess(task, call.answer)).success) === c.raw);
        const { text, accepted, changed } = acceptJSON(call.answer, oneObject);
        check(accepted === (object || changed));
        const correct = accepted && (await assess(task, text)).success;
        if (object || c.changed) check(changed === c.changed && correct === c.delivered);
        else additional.push([changed, correct]);
      }
    }
  }
  return additional;
}

// An application demands one object on every extraction. A well-formed
// wrong answer still stops the retry. The grader cannot request a new call.
function pairs({ study, data }, additional) {
  let index = 0;
  const rows = [];
  for (const [i, block] of data.blocks.entries()) {
    for (const [j, trial] of block.trials.entries()) {
      if (study.blocks[i].schedule[j].workload !== 'extraction') continue;
      const calls = trial.calls.map(c => {
        if (c.object || c.changed) return c;
        const tuple = additional[index++];
        check(Array.isArray(tuple) && tuple.length === 2 && tuple.every(x => typeof x === 'boolean') &&
          (tuple[0] || !tuple[1]));
        return { ...c, changed: tuple[0], delivered: tuple[1] };
      });
      for (const arm of ['baseline', 'optimized']) {
        const ape = arm === 'optimized';
        const key = ape ? 'delivered' : 'raw';
        const paid = ape && calls[0].changed ? calls.slice(0, 1) : calls;
        const last = paid.at(-1);
        const usage = Object.fromEntries(units.map(u => [u, paid.reduce((n, c) => n + c[u], 0)]));
        const changed = ape && last.changed;
        rows.push({ agent: block.agent, repeat: block.repeat, id: trial.id, arm, ...usage,
          calls: paid.length, first: paid[0][key], success: last[key], changed,
          wrong: (last.object || changed) && !last[key], lost: ape && calls.at(-1).raw && !last[key] });
      }
    }
  }
  check(index === additional.length);
  return rows;
}

function compare({ study, original }, agent, band, rows) {
  const { uses, repeats } = study.plan;
  const prior = original[agent][band];
  const ids = study.items.filter(t => t.workload === 'extraction').map(t => t.id);
  const result = score({ rates: prior.retry.rates, uses, repeats, ids, setup: { baseline: 0, optimized: 0 } }, rows);
  for (const view of [result, ...result.byRepeat]) {
    const subset = rows.filter(r => !view.repeat || r.repeat === view.repeat);
    view.lost = subset.filter(r => r.lost).length;
    for (const arm of ['baseline', 'optimized']) {
      const active = subset.filter(r => r.arm === arm);
      const out = view[arm];
      out.calls = active.reduce((n, r) => n + r.calls, 0);
      out.changed = active.filter(r => r.changed).length;
      out.stillWrong = active.filter(r => r.changed && r.wrong).length;
      if (arm === 'baseline') {
        const before = view.repeat ? prior.retry.byRepeat[view.repeat - 1] : prior.retry;
        check(same(out, before.baseline));
      }
      out.wrong = active.filter(r => r.wrong).length;
      out.tokens = out.input + out.output + out.cacheRead + out.cacheWrite;
    }
  }
  const { code, classification, writing } = prior;
  return { extraction: result, code, classification, writing };
}

const encode = rows => '[\n  ' + rows.map(r => JSON.stringify(r)).join(',\n  ') + '\n]\n';

export async function report(additional) {
  const base = await inputs();
  if (additional === undefined) additional = JSON.parse(await readText(file));
  check(Array.isArray(additional) && sha256(encode(additional)) === decisions);
  const rows = pairs(base, additional);
  const results = {};
  for (const agent of Object.keys(base.original)) {
    results[agent] = {};
    for (const band of ['observed', 'full']) {
      results[agent][band] = compare(base, agent, band, rows.filter(r => r.agent === agent));
    }
  }
  return results;
}

async function main(action) {
  if (action === 'verify') return console.log(JSON.stringify(await report(), null, 2));
  if (!['record', 'replay'].includes(action)) throw Error('Use verify, record or replay.');
  const rows = await observe(await inputs());
  await report(rows);
  if (action === 'record') {
    await writeFile(file, encode(rows), { flag: 'wx' });
  } else check(same(rows, JSON.parse(await readText(file))));
  console.log('Verified receipts and', rows.length, 'additional object decisions.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv[2]).catch(() => {
    console.error('Verification failed. Check the comparison inputs and command.');
    process.exitCode = 1;
  });
}
