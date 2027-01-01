import { readText } from '../../run.mjs';
import { markSections, overviewGuide } from '../../../profiles/overview-guide.mjs';
import { folderGuide } from '../../../profiles/folder-guide.mjs';
import { guidance, rule } from '../workspace/client.mjs';

export const paths = ['loans', 'rooms', 'holds', 'cards', 'events', 'returns'].map(s => 'packages/' + s);
export const original = guidance + '\n' +
  'Each JavaScript module has one named function. Keep the signature. Use no imports or exports. ' +
  'File paths are relative to the starting folder or the Git root.\n\n' +
  await readText(new URL('handbook.md', import.meta.url));
export const marked = markSections(original, paths, false);
export function layout(agent, arm) {
  const file = agent === 'codex' ? 'AGENTS.md' : 'CLAUDE.md';
  if (arm === 'baseline') return { root: original, sections: [] };
  if (arm === 'scoped') return folderGuide(marked, file, rule);
  if (arm === 'optimized') return overviewGuide(original, file, rule, paths);
  throw Error('Unknown study arm.');
}
