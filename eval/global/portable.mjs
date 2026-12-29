// File exchange only. The model runner never needs the local answer key.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { sha256 } from '../run.mjs';
import { compareRound, fixture, settings } from './run.mjs';
import { markdown, summarize } from './report.mjs';

const format = 'ape-practice-v1';
const rates = { input: 1, output: 4 };
const controls = {
  temperature: settings.options.temperature, seed: settings.options.seed, thinking: settings.think,
  contextTokens: settings.options.num_ctx, maxOutputTokens: settings.options.num_predict,
};
const scope = 'Public prompt practice only. First and final passes coincide. Counts and model identity are supplied by the runner. ' +
  'Estimates use $1 per million input tokens and $4 per million output tokens, including failures and no cache discount. ' +
  'Compare prompts within this run. Provider bills and coding agent performance can differ.';
const usage = `node eval/global/portable.mjs export prompts.local.json
node eval/global/portable.mjs grade replies.local.json [--json]
Offline file exchange for 128 calls per model. See eval/global/PORTABLE.md for the reply format.`;

function check(ok, message) {
  if (!ok) throw Error(message);
}
function fields(row, keys) {
  return row && typeof row === 'object' && !Array.isArray(row) &&
    isDeepStrictEqual(Object.keys(row).sort(), keys.split(' ').sort());
}

// Include position, so the two appearances of identical messages have distinct IDs.
function trialID(digest, index, messages) {
  return sha256(JSON.stringify([format, digest, controls, index, messages]));
}

export async function pack() {
  const data = await fixture();
  const trials = [];
  for (const round of [1, 2]) {
    // Let the regular runner construct both roles and reverse the schedule.
    // The empty response is discarded. This export does not measure a model.
    await compareRound(data.groups, round, messages => {
      trials.push({ id: trialID(data.fixture, trials.length, messages), messages });
      return { response: '' };
    });
  }
  check(trials.length === 128, 'Unexpected practice schedule.');
  return { format, fixture: data.fixture, settings: { ...controls }, trials };
}

function parse(raw) {
  const invalid = 'Use a single UTF-8 JSON object with unique keys and integer token counts.';
  check(typeof raw === 'string' && raw.length <= 2 ** 21, invalid);
  let record;
  try { record = JSON.parse(raw); } catch { throw Error(invalid); }
  // Count member separators outside strings. JSON.parse alone silently
  // drops repeated keys, including their escaped equivalents.
  const skeleton = raw.replace(/"(?:[^"\\]|\\.)*"/g, '""');
  let members = 0;
  for (const pending = [record]; pending.length;) {
    const value = pending.pop();
    if (value && typeof value === 'object') {
      if (!Array.isArray(value)) members += Object.keys(value).length;
      for (const child of Object.values(value)) pending.push(child);
    }
  }
  check(members === skeleton.split(':').length - 1 && !/\d[.eE]/.test(skeleton), invalid);
  return record;
}

export async function grade(raw) {
  const run = parse(raw);
  const data = await fixture();
  check(fields(run, 'format fixture settings unsupported trials') && run.format === format &&
    run.fixture === data.fixture && isDeepStrictEqual(run.settings, controls),
    'The reply file must match the exported format, fixture and requested settings.');
  check(Array.isArray(run.unsupported) && run.unsupported.length === new Set(run.unsupported).size &&
    run.unsupported.every(k => ['temperature','seed','thinking','contextTokens'].includes(k)),
    'List unavailable optional controls once each in unsupported.');
  check(Array.isArray(run.trials) && run.trials.length === 128, 'Supply all 128 trials in the exported order.');
  const model = run.trials[0]?.model;
  check(typeof model === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:@+/-]{0,127}$/.test(model),
    'Use a public model identifier including its revision when available.');
  let index = 0;
  const rounds = [];
  for (const round of [1, 2]) {
    rounds.push(await compareRound(data.groups, round, messages => {
      const expectedID = trialID(data.fixture, index, messages);
      const trial = run.trials[index++];
      check(fields(trial, 'id model input output reason response') &&
        trial.id === expectedID && trial.model === model, 'Mismatched trial or model at position ' + index + '.');
      const { input, output, reason, response } = trial;
      check([input, output].every(n => Number.isSafeInteger(n) && n > 0) &&
        output <= controls.maxOutputTokens && input + output <= controls.contextTokens,
        'Missing or invalid token counts at position ' + index + '.');
      check(['stop', 'length'].includes(reason) && typeof response === 'string' && response.isWellFormed(),
        'Invalid completion at position ' + index + '.');
      // Keep the full price of a truncated output, even if its prefix matches.
      return { input, output, total: input + output, reason, response: reason === 'stop' ? response : '' };
    }));
  }
  check(index === run.trials.length, 'Unexpected practice schedule.');
  const groups = data.groups.map(({ language, task }) => ({ language, task }));
  for (const task of new Set(groups.map(g => g.task))) groups.push({ language: 'all', task });
  groups.push({ language: 'all', task: 'all' });
  const rows = [0, 1, 2].flatMap(round => {
    const records = round ? rounds[round - 1] : rounds.flat();
    return groups.map(({ language, task }) => ({
      language, task, round,
      ...summarize(records.filter(t => (language === 'all' || language === t.language) &&
        (task === 'all' || task === t.task)), rates),
    }));
  });
  return { model, format, fixture: data.fixture, settings: { ...controls }, unsupported: run.unsupported,
    rates: { ...rates }, scope, rows };
}

export function display(report) {
  const missing = report.unsupported.join(', ') || 'none reported';
  return [scope, 'Unavailable settings · ' + missing,
    'Original → shorter. A dash means no successes. Each round repeats the same cases.', '',
    markdown([report], true)].join('\n');
}

async function main(args) {
  if (!args.length || (args.length === 1 && args[0] === '--help')) return console.log(usage);
  const [mode, file, flag] = args;
  check(file?.endsWith('.local.json') && (args.length === 2 ||
    (args.length === 3 && mode === 'grade' && flag === '--json')) && ['export','grade'].includes(mode), usage);
  if (mode === 'export') {
    const data = await pack();
    try { await writeFile(file, JSON.stringify(data, null, 2) + '\n', { flag: 'wx', mode: 0o600 }); }
    catch { throw Error('Choose an unused writable .local.json file.'); }
    return console.log('Exported 128 ordered requests. No model was called.');
  }
  let raw;
  try { raw = new TextDecoder('utf-8', { fatal: true }).decode(await readFile(file)); }
  catch { throw Error('Choose a readable UTF-8 .local.json file.'); }
  const report = await grade(raw);
  console.log(flag ? JSON.stringify(report, null, 2) : display(report));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
