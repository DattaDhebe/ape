import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sha256, readText } from '../../run.mjs';
import { local } from '../collect.mjs';
import { blockData, protocol, agents, languages, tasks } from '../constrained/run.mjs';
import { validate } from '../constrained/report.mjs';
import { score } from '../score.mjs';
import { literalCheck } from '../../../profiles/accept-literal.mjs';

const at = name => new URL(name, import.meta.url);
const read = async name => JSON.parse(await readText(at(name)));
const formats = ['plain', 'ticks', 'bold', 'fence'];
export async function study() {
  const freeze = await read('plan.json');
  for (const [name, digest] of Object.entries(freeze.sources)) {
    assert.equal(sha256(await readText(at(name))), digest, 'Changed input ' + name);
  }
  const original = await protocol();
  assert.equal(original.hash, freeze.original);
  const publicData = await read('../constrained/evidence.json');
  validate(original, publicData);
  const originalBlocks = original.blocks.filter(b => b.arm === 'baseline');
  const baseline = publicData.filter(b => b.arm === 'baseline');
  const { classification, extraction } = original.plan.contracts;
  const { prefix, digits, absent } = extraction;
  const checks = {
    classification: literalCheck('--label', classification.labels.join('/')),
    extraction: literalCheck('--id', [prefix, digits, absent].join('/')),
  };
  assert.ok(checks.classification && checks.extraction);
  return { original, baseline, originalBlocks, checks };
}

// Recheck every local baseline against the published schedule, charges and
// exact grades before using any replies. Export only format and grade.
export async function decisions({ original, baseline, originalBlocks, checks }) {
  const results = [];
  for (const [index, block] of originalBlocks.entries()) {
    assert.deepEqual(await blockData(original, block), baseline[index]);
    const { agent, repeat, schedule } = block;
    const path = join(local, 'constrained-' + agent + '-' + repeat + '-baseline.jsonl');
    const lines = (await readFile(path, 'utf8')).trimEnd().split('\n');
    const resultsForBlock = [];
    for (const [i, task] of schedule.entries()) {
      const { status, answer } = JSON.parse(lines[3 * i + 3]);
      const prior = baseline[index].trials[i];
      assert.equal(status, prior.status);
      assert.equal(answer === task.expected, prior.pass);
      const result = status === 'complete' && checks[task.task](answer);
      const format = result.accepted ? result.format : status === 'complete' ? 'declined' : 'incomplete';
      resultsForBlock.push({ format, pass: result.accepted === true && result.text === task.expected });
    }
    results.push({ agent, repeat, decisions: resultsForBlock });
  }
  return results;
}

export function observations({ baseline }, evidence) {
  assert.equal(evidence.length, baseline.length);
  const rows = [];
  for (const [i, { agent, repeat, trials }] of baseline.entries()) {
    const { decisions, ...header } = evidence[i];
    assert.deepEqual(header, { agent, repeat });
    assert.ok(Array.isArray(decisions) && decisions.length === trials.length);
    for (const [j, trial] of trials.entries()) {
      const { format, pass } = decisions[j];
      assert.deepEqual(decisions[j], { format, pass });
      assert.ok([...formats, 'declined', 'incomplete'].includes(format));
      assert.equal(format === 'incomplete', trial.status !== 'complete');
      assert.equal(typeof pass, 'boolean');
      assert.ok(!pass || formats.includes(format));
      assert.equal(format === 'plain' && pass, trial.pass);
      rows.push({ ...trial, agent, repeat, format, delivered: pass });
    }
  }
  assert.equal(rows.length, 240);
  return rows;
}

export function summarize({ original }, rows) {
  const { rates, uses, repeats } = original.plan;
  const reports = [];
  for (const agent of agents) for (const task of tasks) for (const language of ['all', ...languages]) {
    const sample = rows.filter(r => r.agent === agent && r.task === task &&
      (language === 'all' || language === r.language));
    const records = sample.flatMap(r => ['baseline', 'optimized'].map(arm => {
      const success = arm === 'baseline' ? r.pass : r.delivered;
      return { arm, id: r.language + '/' + r.id, repeat: r.repeat, first: success, success, ...r.charge };
    }));
    const ids = [...new Set(records.map(r => r.id))];
    const price = rates => score({ rates, uses, repeats, setup: { baseline: 0, optimized: 0 }, ids }, records);
    const discounted = price(rates);
    const full = price({ ...rates, cacheRead: rates.input, cacheWrite: rates.input });
    for (const repeat of [0, 1, 2]) {
      const group = sample.filter(r => !repeat || r.repeat === repeat);
      const view = report => repeat ? report.byRepeat[repeat - 1] : report;
      const a = view(discounted), b = view(full);
      const { attempts, input, output, cacheRead, cacheWrite, variableCost } = a.baseline;
      assert.equal(variableCost, a.optimized.variableCost);
      const count = test => group.filter(test).length;
      reports.push({ agent, task, language, repeat, attempts, before: a.baseline.first, after: a.optimized.first,
        wrongPlain: count(r => r.format === 'plain' && !r.pass),
        wrongUnwrapped: count(r => formats.includes(r.format) && r.format !== 'plain' && !r.delivered),
        declined: count(r => r.format === 'declined'), incomplete: count(r => r.format === 'incomplete'),
        input, output, cacheRead, cacheWrite, tokens: input + output + cacheRead + cacheWrite,
        spend: variableCost, perBefore: a.baseline.costPerSuccess, perAfter: a.optimized.costPerSuccess,
        savings: a.savings, fullSpend: b.baseline.variableCost, fullBefore: b.baseline.costPerSuccess,
        fullAfter: b.optimized.costPerSuccess, fullSavings: b.savings });
    }
  }
  return reports;
}

export async function published() {
  const plan = await study();
  return summarize(plan, observations(plan, await read('evidence.json')));
}

async function main(action) {
  assert.ok(['verify', 'record', 'replay'].includes(action));
  if (action !== 'verify') {
    const plan = await study();
    const data = await decisions(plan);
    observations(plan, data);
    if (action === 'record') {
      await writeFile(at('evidence.json'), JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
    } else assert.deepEqual(data, await read('evidence.json'));
  }
  const result = await published();
  console.table(result.filter(r => !r.repeat && r.language === 'all').map(r => ({
    agent: r.agent, task: r.task, n: r.attempts, before: r.before, after: r.after,
    wrongPlain: r.wrongPlain, wrongUnwrapped: r.wrongUnwrapped, declined: r.declined,
    incomplete: r.incomplete, tokens: r.tokens, usd: r.spend, saving: r.savings,
  })));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try { await main(process.argv[2] ?? 'verify'); }
  catch { console.error('Replay failed. Check frozen inputs, ledger alignment and file availability.'); process.exitCode = 1; }
}
