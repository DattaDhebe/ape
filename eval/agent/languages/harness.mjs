import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readText, sha256 } from '../../run.mjs';

// Run the existing three-arm harness unchanged. In its private installation
// tree only, supply a reviewed translation in place of the earlier candidate.
// The test server, tools, project setup and opening checks are identical.
export async function withHarness({ plan, locale }, work) {
  const guides = JSON.parse(await readText(new URL('../../../profiles/languages.json', import.meta.url)));
  if (!['es', 'hi', 'ja'].includes(locale) || !guides[locale]) throw Error('Unsupported study language.');
  const parent = await realpath(tmpdir());
  const root = await mkdtemp(join(parent, 'ape-language-'));
  const candidate = join(root, 'profiles', 'grounded.md');
  try {
    for (const [name, digest] of Object.entries(plan.harness)) {
      if (!/^(?:[a-z0-9-]+\/)*[a-z0-9.-]+\.(?:mjs|md|js)$/.test(name)) throw Error('Invalid harness file.');
      const text = await readText(new URL('../../../' + name, import.meta.url));
      if (sha256(text) !== digest) throw Error('Use frozen collection file ' + name);
      const path = join(root, name);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, text, { flag: 'wx', mode: 0o600 });
    }
    await writeFile(candidate, guides[locale] + '\n', { flag: 'wx', mode: 0o600 });
    const load = name => import(pathToFileURL(join(root, 'eval', 'agent', 'grounded', name + '.mjs')).href);
    const { withProjects } = await load('client');
    const { execute } = await load('transport');
    const { checkStable } = await load('probe');
    await withProjects(open => work({ open, execute, checkStable }));
    if (await readFile(candidate, 'utf8') !== guides[locale] + '\n') throw Error('Guide changed during study.');
  } finally {
    if (relative(root, await realpath(root)) || dirname(root) !== parent) throw Error('Harness root changed.');
    await rm(root, { recursive: true, maxRetries: 6 });
  }
}
