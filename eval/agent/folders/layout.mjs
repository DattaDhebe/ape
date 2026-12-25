import { readText } from '../../run.mjs';
import { folderGuide } from '../../../profiles/folder-guide.mjs';
import { guidance, rule } from '../workspace/client.mjs';

const handbook = await readText(new URL('../scoped/handbook.md', import.meta.url));
// Real project constraints, identical in both arms. No grading answers or
// examples from any request are part of the instructions.
export const conventions = guidance + '\n' +
  'Each JavaScript module contains one named function declaration without imports or exports. ' +
  'Keep the signature. Add regression tests in tests.json next to the module. Use a JSON array of objects ' +
  'with args (an array of positional arguments) and expected (the return value). ' +
  'The check tool runs public and added tests. File paths are local to the starting folder or relative to the Git root.';
export const original = conventions + '\n\n' + handbook;
export const layout = agent => folderGuide(original, agent === 'codex' ? 'AGENTS.md' : 'CLAUDE.md', rule);
