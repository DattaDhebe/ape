// Count literal APE copies in fresh client requests. Code samples and
// comments can occupy input even when they are not active instructions.
// The rejecting mock runs no model, saves no prompts and executes no tools.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { session, verifyActivation, withProject } from './check-setup.mjs';

const { values: { agent } } = parseArgs({ options: { agent: { type: 'string', default: 'both' } } });
if (!['codex', 'claude', 'both'].includes(agent)) throw new Error('Choose --agent codex, claude or both.');
const rule = (await readFile(new URL('../profiles/coding.md', import.meta.url), 'utf8')).trim();
const prompt = 'Fix the cart total so empty carts return zero.';
const marker = 'Keep the cart identifiers compatible.';
const rows = [];

for (const client of agent === 'both' ? ['codex', 'claude'] : [agent]) {
  const guide = client === 'codex' ? 'AGENTS.md' : 'CLAUDE.md';
  const cases = [
    ['single', rule],
    ['two active lines', rule + '\n\n' + rule],
    ['fenced example and active line', '~~~text\n' + rule + '\n~~~\n\n' + rule],
    ['comment and active line', '<!-- ' + rule + ' -->\n\n' + rule],
    ['shared and local guides', rule, { [client === 'codex' ? 'CLAUDE.md' : 'AGENTS.md']: rule }],
    ['parent and child guides', rule, { ['src/' + guide]: rule }],
    ...(client === 'claude' ? [
      ['import and local line', '@AGENTS.md\n\n' + rule, { 'AGENTS.md': rule }],
      ['repeated import', '@AGENTS.md\n\n@AGENTS.md', { 'AGENTS.md': rule }],
      ['two import spellings', '@AGENTS.md\n\n@./AGENTS.md', { 'AGENTS.md': rule }],
    ] : [
      ['override without rule', rule, { 'AGENTS.override.md': marker }],
    ]),
  ];
  for (const [scenario, content, extra = {}] of cases) {
    await withProject(async ({ cwd, root }) => {
      const nested = Object.hasOwn(extra, 'src/' + guide);
      const dir = nested ? join(cwd, 'src') : cwd;
      if (nested) await mkdir(dir);
      const main = extra['AGENTS.override.md'] ? content : marker + '\n\n' + content;
      for (const [name, text] of Object.entries({ [guide]: main, ...extra })) {
        await writeFile(join(cwd, name), text + '\n', { flag: 'wx' });
      }
      let copies;
      await session(dir, join(root, 'home'), client, packet => {
        const count = verifyActivation(packet, client, prompt, marker, 1);
        copies = count(rule);
      }, prompt);
      rows.push({ client, scenario, copies });
    });
  }
}
console.table(rows);
