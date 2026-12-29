// The lab can run from the public docs directory without network dependencies.
// The Node-only host validator is unnecessary for the fixed examples. No
// untrusted testcase or executable code is accepted by the web exercise.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export async function exportLab(check = false) {
  const src = new URL('../integrations/patch-search/', import.meta.url);
  const dest = new URL('../docs/patch-search/', import.meta.url);
  if (!check) await mkdir(new URL('vendor/', dest), { recursive: true });
  for (const file of ['index.mjs', 'vendor/acorn.mjs', 'vendor/LICENSE', 'review.mjs']) {
    const bytes = file === 'review.mjs' ?
      Buffer.from("// The web exercise only runs fixed local checks.\nexport { findPatch, singleEdits } from './index.mjs';\n") :
      await readFile(new URL(file, src));
    const out = new URL(file, dest);
    if (check) {
      if (!bytes.equals(await readFile(out))) throw Error('Outdated lab asset ' + file);
    } else await writeFile(out, bytes);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await exportLab(process.argv[2] === '--check');
}
