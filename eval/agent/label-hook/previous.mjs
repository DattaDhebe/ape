// Retrospective only. Public records establish exact grades and source receipts.
// Distinguishing the different kinds of wrong answers requires local replay.
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { matches, readText, sha256 } from '../../run.mjs';
import { protocol, readBlock, source } from '../workbench-role/run.mjs';
import { summarize } from '../workbench-role/summary.mjs';
import { outcome } from './run.mjs';

const file = new URL('previous.json', import.meta.url);
const evidence = '91dc547ebe8bb9639fc44808b02fea160bc616afd595d78c6ee091649b1e75a4';
const published = '2d2b951e96c07a2ac6d58387a21ca87474630ee6877ad50e804bd3dc4460436c';
// In order from workbench-role/exact.json, including the two lists in source files.
const options = [
  ['New', 'Used', 'Display'],
  ['Grupo', 'Individual', 'Cortesía'],
  ['Couleur', 'Monochrome', 'Création'],
  ['S', 'M', 'L'],
  ['Pendiente', 'Listo', 'Recogido', 'Anulado'],
  ['Ponctuel', 'Retard', 'Tolérance'],
];
const categories = ['correct', 'wrong', 'wrappedCorrect', 'wrappedWrong', 'other', 'incomplete'];

function regrade(item, trial, raw) {
  const { id, status, calls, tools, empty, grade } = trial;
  if (typeof raw?.answer !== 'string' || !same(raw, { id, status, calls, tools, answer: raw.answer }) ||
      !raw.answer.trim() !== empty || matches(raw.answer, item.expected) !== grade) {
    throw Error('Local classification does not match the published trial.');
  }
  return outcome(item, raw);
}

function aggregate(rows) {
  const groups = [];
  for (const { agent, arm, kind, source } of rows) {
    let group = groups.find(g => g.agent === agent && g.arm === arm);
    if (!group) {
      group = { agent, arm, attempts: 0, ...Object.fromEntries(categories.map(k => [k, 0])),
        missingSource: 0, wrappedCorrectMissingSource: 0 };
      groups.push(group);
    }
    group.attempts++;
    group[kind]++;
    if (source === 'missing') {
      group.missingSource++;
      if (kind === 'wrappedCorrect') group.wrappedCorrectMissingSource++;
    }
  }
  return groups;
}

export async function workbench() {
  const study = await protocol();
  const text = await source('evidence.json');
  if (sha256(text) !== evidence) throw Error('Unexpected workbench evidence.');
  const data = JSON.parse(text);
  summarize(study, data); // checks the frozen plan, schedules, usage and grades
  const items = new Map(study.items.filter(t => t.workload === 'classification').map((t, i) => {
    const labels = options[i];
    const prompt = [t.request, ...Object.values(t.files)].join('\n');
    if (!labels.includes(t.expected) || labels.some(label => !prompt.includes(label))) {
      throw Error('Unexpected workbench labels.');
    }
    return [t.id, { ...t, labels }];
  }));
  return { study, blocks: data.blocks, items };
}

// Only the record and replay commands supply a reader. Never forward a local
// JSON parse error, which can include a fragment of an answer or a path.
export async function diagnose({ study, blocks, items }, { rows, read }) {
  const checked = [];
  for (const [i, { agent, arm, repeat, trials }] of blocks.entries()) {
    let local;
    if (read) {
      try { local = await read(study, study.blocks[i]); }
      catch { throw Error('Cannot read the original workbench records.'); }
    }
    for (const [j, trial] of trials.entries()) {
      const { id, status, grade, pass } = trial;
      const item = items.get(id);
      if (!item) continue;
      const source = item.inline ? 'inline' : trial.tools.some(a => a.source && a.received) ? 'received' : 'missing';
      const kind = read ? regrade(item, trial, local?.trials?.[j]) : rows?.[checked.length]?.kind;
      if (!categories.includes(kind) || (kind === 'incomplete') !== (status !== 'complete') ||
          status === 'complete' && (kind === 'correct') !== grade ||
          (kind === 'correct' && source !== 'missing') !== pass) throw Error('Inconsistent classification.');
      checked.push({ agent, arm, repeat, id, status, source, kind });
    }
  }
  if (checked.length !== 72 || rows !== undefined && !same(rows, checked)) {
    throw Error('Classification records do not match.');
  }
  return { rows: checked, totals: aggregate(checked) };
}

async function load() {
  const text = await readText(file);
  if (sha256(text) !== published) throw Error('Unexpected previous.json.');
  return JSON.parse(text);
}

export async function previous() {
  return (await diagnose(await workbench(), { rows: await load() })).totals;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const action = process.argv[2];
  if (!['record', 'replay', 'verify'].includes(action)) throw Error('Use record, replay or verify.');
  const { rows, totals } = await diagnose(await workbench(), {
    read: action === 'verify' ? undefined : readBlock,
    rows: action === 'record' ? undefined : await load(),
  });
  if (action === 'record') {
    const text = '[\n  ' + rows.map(r => JSON.stringify(r)).join(',\n  ') + '\n]\n';
    await writeFile(file, text, { flag: 'wx' });
  }
  for (const group of totals) console.log(JSON.stringify(group));
}
