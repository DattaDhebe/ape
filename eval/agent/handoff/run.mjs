import { execFileSync } from 'node:child_process';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { readText, sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { executable } from '../runtime.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';
import { protocol as previous } from '../precheck/run.mjs';
import { withProjects } from '../precheck/fixture.mjs';
import { execute } from '../precheck/transport.mjs';
import { acceptJSON, objectShape } from '../../../profiles/accept.mjs';

export const source = file => readText(new URL(file, import.meta.url));
const ledger = join(local, 'handoff.jsonl');
const line = row => JSON.stringify(row) + '\n';
const append = row => appendFile(ledger, line(row));

export async function protocol() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  for (const [file, hash] of Object.entries(plan.sources)) {
    if (sha256(await source(file)) !== hash) throw new Error('Changed input ' + file);
  }
  const parent = await previous();
  for (const key of ['agents', 'toolHashes', 'rates', 'runtime', 'context', 'limit', 'uses', 'output', 'temperature']) {
    if (!same(parent.plan[key], plan[key])) throw new Error('Unexpected client settings.');
  }
  const items = JSON.parse(await source('tasks.json'));
  const shapes = JSON.parse(await source('shapes.json'));
  const { workloads } = plan;
  if (items.length !== 24 || Object.keys(shapes).length !== 24 || plan.repeats !== 3 ||
      new Set(items.map(t => t.request)).size !== 24 ||
      items.some(({ id, request, workload, expected }, i) => !request?.trim() ||
        workload !== workloads[Math.floor(i / 12)] || id !== workload + '-' + String(1 + i % 12).padStart(2, '0') ||
        !objectShape(shapes[id])(JSON.stringify(expected)))) throw new Error('Invalid inventory.');
  const order = items.slice(0, 12).flatMap((t, i) => [t.id, items[i + 12].id]);
  const blocks = [];
  for (const repeat of [1, 2, 3]) {
    const ids = repeat === 1 ? order : repeat === 2 ? order.toReversed() : [...order.slice(9), ...order.slice(0, 9)];
    for (const agent of repeat === 2 ? ['claude', 'codex'] : ['codex', 'claude']) {
      const controlFirst = (agent === 'codex') === (repeat !== 2);
      for (const arm of controlFirst ? ['baseline', 'optimized'] : ['optimized', 'baseline']) {
        blocks.push({ agent, arm, repeat, ids });
      }
    }
  }
  return { planSha256: sha256(raw), plan, items, shapes, blocks };
}

// Grading happens only after the host decides whether to try again.
// The validator receives a final text and field names/types, never values
// from the rubric. No model-generated text goes into a retry request.
export function decide(arm, status, text, validate) {
  if (!['baseline', 'optimized'].includes(arm)) throw new Error('Unknown consumer.');
  if (status !== 'complete') return { accepted: false, changed: false, text: '' };
  if (arm === 'optimized') return acceptJSON(text, validate);
  return { accepted: validate(text), changed: false, text };
}

export async function task({ arm, request, spec, suffix, attempt }) {
  const validate = objectShape(spec);
  const tries = [];
  for (const query of [request, request + suffix]) {
    const { status, answer = '', calls, tools = [], problem } = await attempt(query);
    const { text, accepted, changed } = decide(arm, status, answer, validate);
    const duplicate = status === 'complete' && !!answer.trim() && tries[0]?.raw === answer;
    tries.push({ status, calls, toolCalls: status === 'unmetered' ? null : tools.length, accepted, changed, duplicate,
      problem: problem ?? null, raw: answer, text });
    if (accepted || status !== 'complete') break;
  }
  return tries;
}

export function score(tries, expected) {
  return tries.map(({ raw, text, ...record }) => ({
    ...record, pass: record.accepted && same(JSON.parse(text), expected),
  }));
}

async function cold(plan, work) {
  for (let tries = 1; tries <= 3; tries++) {
    let ready = false;
    try {
      return await withLocalServer(async endpoint => {
        if (!same(await localModel(plan.runtime.model, endpoint), plan.runtime)) throw new Error('Changed local model.');
        await waitForCold(endpoint);
        ready = true;
        return work(endpoint);
      }, { context: plan.context, warm: true });
    } catch (error) {
      if (ready || tries === 3 || !/timed out|timeout/i.test(error.message + ' ' + error.name)) throw error;
    }
  }
}

async function collectBlock(study, block, open, starts, compare) {
  const { plan, shapes, items } = study;
  const { agent, arm, repeat, ids } = block;
  const version = execFileSync(executable(agent), ['--version'], { encoding: 'utf8', windowsHide: true }).trim();
  if (version !== plan.agents[agent]) throw new Error('Changed client.');
  const trials = [];
  while (trials.length < ids.length) {
    await cold(plan, async endpoint => {
      while (trials.length < ids.length) {
        const id = ids[trials.length];
        const { request, expected } = items.find(t => t.id === id);
        const tries = await task({ arm, request, spec: shapes[id], suffix: plan.retrySuffix,
          async attempt(query) {
            const retry = query !== request;
            await append({ start: id, agent, arm, repeat, retry });
            const result = await execute({
              open, agent, plan, endpoint, arm: 'baseline',
              item: { id, request: query, files: { 'README.md': 'Sample project.\n' }, inline: true },
              firstInput(hash) {
                if (retry) return;
                if (compare && starts.get(id) !== hash) throw new Error('Unmatched initial inputs for ' + id);
                if (!compare) starts.set(id, hash);
              },
              onCharge: charge => append({ charge }),
            });
            if (result.shownAt !== null) throw new Error('Unexpected hook.');
            if (result.status !== 'unmetered') {
              const response = await fetch(endpoint + '/api/ps', { redirect: 'error', signal: AbortSignal.timeout(10000) });
              const models = (await response.json()).models;
              if (!response.ok || models?.length !== 1 || models[0].digest !== plan.runtime.digest ||
                  models[0].context_length !== plan.context) throw new Error('Model or context changed.');
            }
            return result;
          },
        });
        const attempts = score(tries, expected);
        await append({ id, attempts });
        trials.push({ id, attempts });
        console.log(agent, arm, repeat, id, attempts.map(a => a.status).join('/'));
        if (attempts.at(-1).status === 'unmetered') return;
      }
    });
  }
  return { agent, arm, repeat, trials };
}

export async function collect(study, open) {
  await mkdir(local, { recursive: true });
  await writeFile(ledger, line({ planSha256: study.planSha256 }), { flag: 'wx', mode: 0o600 });
  for (let i = 0; i < study.blocks.length; i += 2) {
    const starts = new Map();
    await collectBlock(study, study.blocks[i], open, starts, false);
    await collectBlock(study, study.blocks[i + 1], open, starts, true);
    if (starts.size !== study.items.length) throw new Error('Missing comparisons.');
    await append({ matched: starts.size });
    console.log('Matched', starts.size, 'first inputs.');
  }
  await append({ complete: study.planSha256 });
}

export async function readLedger(study, raw = null) {
  const lines = (raw ?? await readFile(ledger, 'utf8')).split('\n');
  function take(expected) {
    const row = JSON.parse(lines.shift());
    if (expected && !same(row, expected)) throw new Error('Mismatched ledger entry.');
    return row;
  }
  take({ planSha256: study.planSha256 });
  const blocks = study.blocks.map(({ ids, ...meta }, i) => {
    const trials = ids.map(id => {
      const charges = [];
      do {
        take({ start: id, ...meta, retry: charges.length > 0 });
        const calls = [];
        while (lines[0]?.startsWith('{"charge":')) {
          const charge = JSON.parse(lines[0]).charge;
          take({ charge });
          calls.push(charge);
        }
        charges.push(calls);
      } while (charges.length === 1 && lines[0]?.startsWith('{"start":'));
      const entry = take();
      if (entry.id !== id || !same(entry.attempts.map(a => a.calls), charges)) throw new Error('Unmatched bill.');
      return entry;
    });
    if (i % 2 === 1) take({ matched: ids.length });
    return { ...meta, trials };
  });
  take({ complete: study.planSha256 });
  if (!same(lines, [''])) throw new Error('Unexpected ledger data.');
  return { planSha256: study.planSha256, blocks };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const study = await protocol();
  if (process.argv[2] === 'audit') console.log(study.planSha256, study.items.length, 'tasks', study.blocks.length, 'blocks');
  else if (process.argv[2] === 'collect') await withProjects(open => collect(study, open));
  else throw new Error('Choose audit or collect.');
}
