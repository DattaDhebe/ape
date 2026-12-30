import { pathToFileURL } from 'node:url';
import { sha256, readText } from '../../run.mjs';
import { submit, guidance } from '../../../profiles/on-demand.mjs';

export const source = file => readText(new URL(file, import.meta.url));
export const languages = ['en', 'es', 'fr', 'ja'];

export async function screen() {
  const plan = JSON.parse(await source('screen.json'));
  for (const [name, hash] of Object.entries(plan.sources)) {
    if (sha256(await source(name)) !== hash) throw new Error('Frozen input changed: ' + name);
  }
  const repairs = JSON.parse(await source('positives.json'));
  const controls = JSON.parse(await source('controls.json'));
  const items = [...repairs, ...controls];
  if (new Set(items.map(t => t.request)).size !== 80 || new Set(items.map(t => t.id)).size !== 80 ||
      repairs.length !== 32 || controls.length !== 48 || items.some(t => !t.request?.trim() || !t.id)) {
    throw new Error('Invalid request manifest.');
  }
  const active = request => submit({ hook_event_name: 'UserPromptSubmit', prompt: request })
    ?.hookSpecificOutput.additionalContext === guidance;
  const rows = languages.map(language => {
    const positive = repairs.filter(t => t.language === language);
    const negative = controls.filter(t => t.language === language);
    if (positive.length !== 8 || negative.length !== 12) throw new Error('Invalid language groups.');
    const selected = list => list.filter(t => active(t.request)).map(t => t.id);
    return { language, hits: selected(positive), unwanted: selected(negative) };
  });
  const accepted = rows.reduce((n, r) => n + r.hits.length, 0);
  const qualified = accepted >= plan.minimum && rows.every(r => r.hits.length >= plan.perLanguage &&
    r.unwanted.length === 0);
  return { items, results: { accepted, rows, qualified } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify((await screen()).results, null, 2));
}
