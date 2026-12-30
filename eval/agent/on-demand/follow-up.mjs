import { pathToFileURL } from 'node:url';
import { sha256 } from '../../run.mjs';
import { repairRequest } from '../../../profiles/on-demand.mjs';
import { repairClause } from '../../../profiles/repair-clause.mjs';
import { source, languages } from './screen.mjs';

export async function followUp() {
  const plan = JSON.parse(await source('follow-up.json'));
  for (const [name, hash] of Object.entries(plan.sources)) {
    if (sha256(await source(name)) !== hash) throw new Error('Changed input: ' + name);
  }
  const items = ['english-japanese.json', 'spanish-french.json'];
  const cases = (await Promise.all(items.map(async f => JSON.parse(await source(f))))).flat();
  if (new Set(cases.map(t => t.request)).size !== 96 || cases.length !== 96) throw new Error('Wrong panel.');
  const checked = languages.flatMap(language => Array.from({ length: 24 }, (_, j) => {
    const id = language + String(j + 1).padStart(2, '0');
    const task = cases.find(t => t.id === id);
    if (!task?.request?.trim()) throw new Error('Invalid request ' + id);
    return { id, request: task.request, language, positive: j < 8 };
  }));
  function grade(accept) {
    const rows = languages.map(language => {
      const chosen = checked.filter(t => t.language === language && accept(t.request));
      return { language, hits: chosen.filter(t => t.positive).map(t => t.id),
        unwanted: chosen.filter(t => !t.positive).map(t => t.id) };
    });
    const accepted = rows.reduce((n, r) => n + r.hits.length, 0);
    return { rows, accepted, qualified: accepted >= plan.minimum &&
      rows.every(r => !r.unwanted.length && r.hits.length >= plan.perLanguage) };
  }
  return { items: checked, first: grade(repairRequest), candidate: grade(repairClause) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { first, candidate } = await followUp();
  console.log(JSON.stringify({ first, candidate }));
}
