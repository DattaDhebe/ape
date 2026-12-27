import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { csv, published } from '../eval/agent/constrained/report.mjs';

export async function constraintFiles() {
  const rows = await published();
  return new Map([
    ['constraints-data.js', 'globalThis.APE_CONSTRAINTS = ' + JSON.stringify(rows) + ';\n'],
    ['constraints.csv', csv(rows)],
  ]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [name, body] of await constraintFiles()) {
    await writeFile(new URL('../docs/languages/' + name, import.meta.url), body);
  }
}
