import { readText, sha256 } from '../../run.mjs';
import { guidance } from '../workspace/client.mjs';
import { installLookup } from '../../../profiles/lookup-reference.mjs';

export const handbook = (await readText(new URL('handbook.md', import.meta.url))).trimEnd();
export const headings = [...handbook.matchAll(/^## (.*)$/gm)].map(m => m[1]);
export const folder = name => 'packages/' + name.split(' ')[0].toLowerCase();
export const paths = headings.map(folder);
export const shared = guidance + '\n' +
  'Each JavaScript module has one named function. Keep the signature. Use no imports or exports. ' +
  'File paths are relative to the starting folder or the Git root.\n\n';
export const original = shared + handbook;

export function setup(agent, approval) {
  return installLookup({ agent, guide: original, reference: handbook, approval });
}

export const pin = { guide: sha256(original), reference: sha256(handbook) };
const preview = setup('codex', pin).preview;
export function supplied(arm, request) {
  if (arm === 'baseline') return original;
  if (arm === 'optimized') return preview(request);
  throw Error('Unexpected setup.');
}
