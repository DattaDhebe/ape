import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { published } from '../eval/agent/changes/evidence.mjs';
import { encodeReport } from './export-two-checks.mjs';

export async function changesScript() {
  return 'globalThis.apeChanges = ' + encodeReport(await published()) + ';\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await writeFile(new URL('../docs/reporter/changes-data.js', import.meta.url), await changesScript());
}
