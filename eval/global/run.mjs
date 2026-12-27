import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { stat, writeFile } from 'node:fs/promises';
import { withLocalServer } from '../agent/context/cold.mjs';
import { readText, sha256 } from '../run.mjs';
import { comparePrompts, parseExamples } from '../../optimize.mjs';

const text = s => typeof s === 'string' && s.trim().length > 0;
export const settings = {
  stream: false, think: false, truncate: false, shift: false,
  options: { seed: 42, temperature: 0, num_ctx: 4096, num_predict: 128 },
};

// Keep one shared key per task. A changed exception should not silently
// change the scoring rule for just one translation.
export function practice(raw) {
  const groups = JSON.parse(raw);
  if (!Array.isArray(groups) || !groups.length) throw Error('Supply an array of task groups.');
  const keys = new Map(), seen = new Set();
  for (const group of groups) {
    const { language, task, baseline, candidate, cases } = group ?? {};
    if (![language, task, baseline, candidate].every(text) || baseline.trim() === candidate.trim() ||
        !/^[a-zA-Z]{2,8}(-[a-zA-Z0-9]{1,8})*$/.test(language) || !/^[a-z][a-z0-9-]*$/.test(task)) {
      throw Error('Provide a language tag, task slug and two distinct instructions.');
    }
    const pair = language.toLowerCase() + '/' + task;
    if (seen.has(pair)) throw Error('Duplicate group ' + pair);
    seen.add(pair);
    const key = parseExamples(cases).map(({ id, expected }) => {
      if (!/^[a-z0-9-]+$/.test(id) || !text(expected)) throw Error('Use stable case IDs and nonempty string answers.');
      return [id, expected];
    });
    if (keys.has(task) && keys.get(task) !== JSON.stringify(key)) {
      throw Error('Match case IDs, order and expected answers for ' + pair);
    }
    keys.set(task, JSON.stringify(key));
  }
  return { groups, fixture: sha256(raw) };
}

export const fixture = async path => practice(await readText(path ?? new URL('practice.json', import.meta.url)));

export function schedule(groups, round) {
  const list = groups.flatMap(({ language, task, baseline, candidate, cases }) =>
    parseExamples(cases).map(item => ({ language, task, baseline, candidate, item })));
  return round === 1 ? list : list.reverse();
}

async function local(endpoint, name) {
  async function api(method, body) {
    const response = await fetch(endpoint + '/api/' + method, {
      redirect: 'error', signal: AbortSignal.timeout(300_000),
      ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
    if (!response.ok) throw Error('Local Ollama ' + method + ' failed with HTTP ' + response.status);
    return response.json();
  }
  const { models } = await api('tags');
  const model = models.find(m => m.name === name || m.name === name + ':latest');
  if (!model || !/^[0-9a-f]{64}$/.test(model.digest) || model.remote_model || model.remote_host ||
      /[:-]cloud$|-cloud:latest$/i.test(model.name)) throw Error('Choose a locally installed model.');
  const { version } = await api('version');
  async function chat(messages) {
    const reply = await api('chat', { model: model.name, messages, ...settings });
    const { prompt_eval_count: input, eval_count: output, done_reason: reason } = reply;
    if (reply.done !== true || !['stop', 'length'].includes(reason) || !text(reply.model) ||
        reply.model !== model.name || typeof reply.message?.content !== 'string' ||
        ![input, output].every(n => Number.isSafeInteger(n) && n > 0) ||
        input + output > settings.options.num_ctx || output > settings.options.num_predict) {
      throw Error('Unverified generation or usage. Discard this incomplete comparison.');
    }
    return { input, output, total: input + output, reason, response: reason === 'stop' ? reply.message.content : '' };
  }
  return { model: model.name, digest: model.digest, version, chat };
}

export async function compareRound(groups, round, chat) {
  const results = [];
  const record = ({ input, output, reason, correct }) => ({ input, output, reason, correct });
  for (const { language, task, baseline, candidate, item } of schedule(groups, round)) {
    const [first, second] = round === 1 ? [baseline, candidate] : [candidate, baseline];
    const [pair] = await comparePrompts(chat, first, second, [item]);
    const [a, b] = round === 1 ? [pair.baseline, pair.guided] : [pair.guided, pair.baseline];
    results.push({ language, task, id: item.id, baseline: record(a), candidate: record(b) });
  }
  return results;
}

export async function run(data, name) {
  const rounds = [];
  let identity;
  for (const round of [1, 2]) {
    const rows = await withLocalServer(async endpoint => {
      const { chat, ...meta } = await local(endpoint, name);
      const check = current => {
        if (identity !== JSON.stringify(current)) throw Error('Model or Ollama version changed.');
      };
      identity ??= JSON.stringify(meta);
      check(meta);
      const result = await compareRound(data.groups, round, chat);
      const { chat: unused, ...final } = await local(endpoint, name);
      check(final);
      return result;
    }, { context: settings.options.num_ctx, warm: true });
    rounds.push(rows);
    console.error(name, 'round', round, 'complete with', rows.length, 'paired requests.');
  }
  return { ...JSON.parse(identity), fixture: data.fixture, settings, rounds };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: {
    cases: { type: 'string' }, model: { type: 'string' }, out: { type: 'string' },
  } });
  const data = await fixture(values.cases);
  const count = schedule(data.groups, 1).length;
  console.error(data.groups.length, 'groups,', count, 'cases,', count * 4, 'calls per model, SHA-256', data.fixture);
  if (values.model !== undefined || values.out !== undefined) {
    if (!text(values.model) || !values.out?.endsWith('.local.json')) {
      throw Error('Specify --model NAME --out FILE.local.json together.');
    }
    if (await stat(values.out).then(() => true, e => { if (e.code !== 'ENOENT') throw e; return false; })) {
      throw Error('Choose an unused output path.');
    }
    const report = await run(data, values.model);
    await writeFile(values.out, JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  }
}
