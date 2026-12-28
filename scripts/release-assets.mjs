import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { bundle } from './bundle.mjs';

const source = file => new URL('../' + file, import.meta.url);
const text = file => readFileSync(source(file), 'utf8');

// Reuse the workbench's deterministic ZIP encoder. Supply the public files
// explicitly in place of the exercise's generated project files.
function archive(files) {
  const workbench = { TextEncoder };
  runInNewContext(text('docs/workbench.js'), workbench);
  workbench.practiceFiles = () => files;
  return Buffer.from(workbench.practiceZip());
}

export function releaseAssets() {
  const guides = {
    'AGENTS.md': text('AGENTS.md'),
    'CLAUDE.md': text('CLAUDE.md'),
    'GEMINI.md': text('GEMINI.md'),
    'agent-prompt-engineer-LICENSE.txt': text('LICENSE'),
  };
  const skill = 'agent-prompt-engineer/';
  const files = new Map([
    ['AGENTS.md', Buffer.from(guides['AGENTS.md'])],
    ['agent-instructions.zip', archive(guides)],
    ['agent-prompt-engineer.zip', archive(Object.fromEntries(['SKILL.md', 'LICENSE', 'agents/openai.yaml']
      .map(file => [skill + file, text('skills/' + skill + file)])))],
    ['prompt-workbench.html', Buffer.from(bundle())],
    ['save-button.zip', readFileSync(source('docs/save-button.zip'))],
  ]);
  for (const name of ['feedback.csv', 'clients.csv']) {
    const file = source('docs/reporter/' + name);
    if (existsSync(file)) files.set(name, readFileSync(file));
  }
  const sums = [...files].map(([name, bytes]) =>
    createHash('sha256').update(bytes).digest('hex') + '  ' + name + '\n');
  files.set('SHA256SUMS', Buffer.from(sums.join('')));
  return files;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [output, ...extra] = process.argv.slice(2);
  const usage = 'Usage: node scripts/release-assets.mjs <output-folder>';
  if (output === '--help' || output === '-h') console.log(usage);
  else if (!output || extra.length) {
    console.error(usage);
    process.exitCode = 1;
  } else {
    try {
      mkdirSync(output, { recursive: true });
      if (readdirSync(output).length) throw Error('Choose a new or empty release folder.');
      for (const [name, bytes] of releaseAssets()) {
        writeFileSync(join(output, name), bytes, { flag: 'wx' });
        console.log(name);
      }
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  }
}
