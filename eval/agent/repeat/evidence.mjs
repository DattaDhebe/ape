import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { readText } from '../../run.mjs';
import { local } from '../collect.mjs';
import { assess, blind } from '../report.mjs';
import { majority, reviewPanel } from '../prefix/report.mjs';
import { matched, protocol, source } from './run.mjs';

const forms = [1, 2, 3].map(n => join(local, 'repeat-review-' + n + '.local.json'));
const json = value => JSON.stringify(value, null, 2) + '\n';
const units = ['input', 'output', 'cacheRead', 'cacheWrite', 'extraCost'];
const dense = a => Array.isArray(a) && Object.keys(a).length === a.length &&
  Object.keys(a).every((key, i) => key === String(i));

function fields(row, keys) {
  if (!row || typeof row !== 'object' || Array.isArray(row) ||
      !same(Object.keys(row).sort(), [...keys].sort())) throw new Error('Unexpected public fields.');
}

function usage(row, context) {
  fields(row, units);
  const input = row.input + row.cacheRead + row.cacheWrite;
  if (units.some(k => !Number.isSafeInteger(row[k]) || row[k] < 0) ||
      !Number.isSafeInteger(input + row.output) || !input || !row.output ||
      input + row.output > context || row.extraCost !== 0) throw new Error('Invalid generated usage.');
}

function checks(votes) {
  if (!dense(votes)) throw new Error('Incomplete votes.');
  return majority(votes);
}

// The public record can audit the schedule, costs and review decisions.
// Checking the actual answer text and executable grades requires private replay.
export function verify(study, data) {
  fields(data, ['digest', 'blocks', 'reviews']);
  if (typeof data.digest !== 'string' || data.digest !== study.digest ||
      !dense(data.blocks) || data.blocks.length !== study.blocks.length || !dense(data.reviews)) {
    throw new Error('Incomplete or mismatched comparison.');
  }
  const decisions = data.reviews.map(checks);
  const reviewed = new Map();
  for (const [i, block] of data.blocks.entries()) {
    const { agent, arm, repeat, schedule } = study.blocks[i];
    fields(block, ['agent', 'arm', 'repeat', 'trials']);
    if (block.agent !== agent || block.arm !== arm || block.repeat !== repeat ||
        !dense(block.trials) || block.trials.length !== schedule.length) throw new Error('Unmatched block.');
    const saved = new Map();
    for (const [j, row] of block.trials.entries()) {
      const id = schedule[j];
      const item = study.items.find(t => t.id === id);
      const writing = item.workload === 'writing' && row.status !== 'unmetered';
      fields(row, ['id', 'status', 'usage', 'kept', 'pass', ...(writing ? ['review', 'empty'] : [])]);
      if (row.id !== id || !['generated', 'reused', 'unmetered'].includes(row.status) ||
          typeof row.pass !== 'boolean' || typeof row.kept !== 'boolean' ||
          (row.kept && (arm !== 'reuse' || row.status !== 'generated')) ||
          (row.status === 'unmetered' && row.pass)) throw new Error('Invalid delivery.');
      if (row.status === 'generated') usage(row.usage, study.plan.context);
      else if (row.usage !== null) throw new Error('Unexpected usage.');
      if (writing) {
        const { review, empty } = row;
        const known = reviewed.get(review);
        if (!Number.isSafeInteger(review) || review < 0 || review >= decisions.length ||
            typeof empty !== 'boolean' || (known && (known.id !== id || known.empty !== empty)) ||
            (empty && (row.kept || data.reviews[review].some(v => v !== '0000'))) ||
            row.pass !== (decisions[review] === '1111')) throw new Error('Inconsistent writing review.');
        reviewed.set(review, { id, empty });
      }
      if (row.status === 'reused') {
        const original = saved.get(id);
        if (!original || row.pass !== original.pass || row.review !== original.review ||
            row.empty !== original.empty) throw new Error('Reuse without a matching saved result.');
      }
      if (row.kept) saved.set(id, row);
    }
  }
  if (reviewed.size !== decisions.length) throw new Error('Unmatched reviews.');
  return data;
}

function responses(study, runs) {
  return blind(study.items, runs.map(({ trials }) => ({
    trials: trials.filter(t => t.status !== 'unmetered'),
  })));
}

export async function record(study, runs, panel) {
  if (!dense(runs) || runs.length !== study.blocks.length || !dense(panel) ||
      !same(panel.map(({ votes, ...r }) => ({ ...r, checks: '' })), responses(study, runs)) ||
      panel.some(r => r.checks !== checks(r.votes))) throw new Error('Unmatched runs or panel.');
  const blocks = [];
  for (const [i, run] of runs.entries()) {
    const { agent, arm, repeat, schedule } = study.blocks[i];
    if (!dense(run.trials) || run.trials.length !== schedule.length) throw new Error('Incomplete private run.');
    const trials = [];
    const saved = new Map();
    for (const [j, t] of run.trials.entries()) {
      const { id, status, answer, kept } = t;
      if (id !== schedule[j] || typeof answer !== 'string' || (kept && !answer.trim()) ||
          (status === 'unmetered' && answer !== '') || (status === 'reused' && saved.get(id) !== answer)) {
        throw new Error('Inconsistent private delivery.');
      }
      if (kept) saved.set(id, answer);
      const item = study.items.find(task => task.id === id);
      const pass = status !== 'unmetered' && (await assess(item, answer, panel)).success;
      if (t.usage !== null) fields(t.usage, units);
      const usage = t.usage === null ? null : Object.fromEntries(units.map(k => [k, t.usage[k]]));
      const row = { id, status, usage, kept, pass };
      if (item.workload === 'writing' && status !== 'unmetered') {
        row.review = panel.findIndex(r => r.request === item.request && r.answer === answer);
        row.empty = !answer.trim();
      }
      trials.push(row);
    }
    blocks.push({ agent, arm, repeat, trials });
  }
  return verify(study, { digest: study.digest, blocks, reviews: panel.map(r => [...r.votes]) });
}

export async function published() {
  return verify(await protocol(), JSON.parse(await source('evidence.json')));
}

async function main(action) {
  if (action === 'verify') {
    const { blocks, reviews } = await published();
    console.log('Verified', blocks.length, 'blocks and', reviews.length, 'anonymous reviews.');
    return;
  }
  if (!['blind', 'record', 'replicate', 'replay'].includes(action)) throw new Error('Use blind, record, replicate, replay or verify.');
  const study = await protocol();
  const runs = await matched(study);
  const original = responses(study, runs);
  const privateFile = { flag: 'wx', mode: 0o600 };
  if (action === 'blind') {
    for (const path of forms) await writeFile(path, json(original), privateFile);
    console.log(original.length, 'distinct writing responses ready for independent reviews.');
    return;
  }
  const votes = await Promise.all(forms.map(async path => JSON.parse(await readText(path))));
  const data = await record(study, runs, reviewPanel(original, votes));
  if (action === 'replay') {
    if (!same(data, await published())) throw new Error('Replay mismatch.');
    console.log('All anonymous observations reproduced.');
    return;
  }
  const text = json(data);
  if (!same(JSON.parse(text), data)) throw new Error('Lossy evidence serialization.');
  if (action === 'replicate') {
    await writeFile(join(local, 'repeat-replication.local.json'), text, privateFile);
    console.log('Stored replication privately.');
    return;
  }
  await writeFile(new URL('evidence.json', import.meta.url), text, { flag: 'wx' });
  console.log('Recorded', data.blocks.length, 'blocks.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await main(process.argv[2]); } catch (error) {
    if (error instanceof SyntaxError) throw new Error('Invalid JSON in repeat results or reviews.');
    throw error;
  }
}
