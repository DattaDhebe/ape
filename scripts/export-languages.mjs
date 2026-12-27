import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { published } from '../eval/agent/languages/matched.mjs';
import { build, csv } from '../eval/agent/languages/metrics.mjs';

// Only compact counters and the public project rules enter the offline report.
export async function languageFiles() {
  const data = await build(await published());
  const source = JSON.stringify(data).replaceAll('<', '\\u003c');
  return new Map([
    ['results.js', 'globalThis.APE_LANGUAGES = ' + source + ';\n'],
    ['comparison.csv', csv(data.rows)],
  ]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [name, body] of await languageFiles()) {
    await writeFile(new URL('../docs/languages/' + name, import.meta.url), body);
  }
}
