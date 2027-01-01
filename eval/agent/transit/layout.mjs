import { readText, sha256 } from '../../run.mjs';
import { guidance, rule } from '../workspace/client.mjs';
import { approvedReference, localReference } from '../../../profiles/local-reference.mjs';

export const handbook = (await readText(new URL('handbook.md', import.meta.url))).trimEnd();
export const headings = [...handbook.matchAll(/^## (.*)$/gm)].map(m => m[1]);
export const folder = name => 'packages/' + name.split(' ')[0].toLowerCase();
export const paths = headings.map(folder);
export const shared = guidance + '\n' +
  'Each JavaScript module has one named function. Keep the signature. Use no imports or exports. ' +
  'File paths are relative to the starting folder or the Git root.\n\n';
export const original = shared + handbook;
export const withRule = original + '\n\n' + rule;

// Both digests are checked from the frozen inputs, before any task is read.
const approval = { guide: sha256(withRule), reference: sha256(handbook) };
const select = approvedReference(withRule, handbook, approval);
export const project = Object.fromEntries(['codex', 'claude'].map(agent =>
  [agent, localReference(agent, withRule, handbook, approval)]));
export function supplied(arm, request) {
  if (arm === 'baseline') return original;
  if (arm === 'scoped') return withRule;
  if (arm === 'optimized') return select(request);
  throw Error('Unknown setup.');
}
