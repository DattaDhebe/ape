import { readText, sha256 } from '../../run.mjs';
import { wantsObject } from '../../../profiles/installed-json.mjs';

export const source = file => readText(new URL(file, import.meta.url));
export async function protocol() {
  const text = await source('plan.json');
  const plan = JSON.parse(text);
  for (const [file, digest] of Object.entries(plan.sources)) {
    if (sha256(await source(file)) !== digest) throw new Error('Changed input ' + file);
  }
  const guide = await source('../../../profiles/coding.md');
  const tasks = [...JSON.parse(await source('extraction.json')), ...JSON.parse(await source('other.json'))];
  const controls = JSON.parse(await source('controls.json'));
  if (tasks.length !== 31 || controls.length !== 40 || plan.repeats !== 2 || plan.uses !== 200 ||
      new Set([...tasks.map(t => t.request), ...controls]).size !== 71) throw new Error('Wrong inventory.');
  const groups = ['extraction', 'classification', 'writing', 'code'].map(workload => {
    const group = tasks.filter(t => t.workload === workload);
    if (group.length !== (workload === 'extraction' ? 16 : 5) ||
        group.some((t, i) => t.id !== 'installed-' + workload + '-' + String(i + 1).padStart(2, '0') ||
          !t.request?.trim() || (workload === 'extraction' ? !t.expected || Array.isArray(t.expected) ||
          typeof t.expected !== 'object' : workload === 'classification' ? !t.expected?.trim() :
          workload === 'writing' ? t.rubric?.length !== 4 :
          t.tests?.length !== 8 || t.tests.some(x => x.preserveInput !== true)))) throw new Error('Invalid ' + workload);
    return group;
  });
  const items = groups[0].flatMap((t, i) => i === 15 ? [t] : [t, groups[1 + i % 3][Math.floor(i / 3)]]);
  const blocks = [['codex', 1], ['claude', 1], ['claude', 2], ['codex', 2]].map(([agent, repeat]) =>
    ({ agent, repeat, schedule: repeat === 1 ? items : [...items].reverse() }));
  const selection = {
    eligible: groups[0].filter(t => wantsObject(t.request)).length,
    other: groups.slice(1).flat().filter(t => wantsObject(t.request)).length,
    controls: controls.filter(wantsObject).length,
  };
  return { plan, planSha256: sha256(text), guide, items, blocks, selection };
}
