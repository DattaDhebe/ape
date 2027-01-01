import { readText, sha256 } from '../../run.mjs';
import { guidance, rule } from '../workspace/client.mjs';
import { start, end, selectSection } from '../../../profiles/section-context.mjs';

export const handbook = (await readText(new URL('handbook.md', import.meta.url))).trimEnd() + '\n';
export const headings = [...handbook.matchAll(/^## (.*)$/gm)].map(m => m[1]);
export const folder = name => 'packages/' + name.split(' ')[0].toLowerCase();
export const paths = headings.map(folder);
export const shared = guidance + '\n' +
  'Each JavaScript module has one named function. Keep the signature. Use no imports or exports. ' +
  'File paths are relative to the starting folder or the Git root.\n\n';
export const original = shared + start + '\n' + handbook + end;
export const withRule = rule + '\n\n' + original;

// In the disposable project the host preapproves one exact original file plus
// the fixed APE rule. Never infer ownership or section boundaries from a user.
export const approved = sha256(withRule);
export function supplied(arm, request) {
  if (arm === 'baseline') return original;
  if (arm === 'scoped') return withRule;
  if (arm === 'optimized') return selectSection(withRule, request, approved);
  throw Error('Unexpected setup.');
}
