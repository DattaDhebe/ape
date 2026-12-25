import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { published } from '../eval/agent/two-checks/account.mjs';

// Render only validated aggregates. No transcript, path, repository data
// or answer from a session is needed by the static page.
export async function twoChecksScript() {
  return 'globalThis.apeTwoChecks = ' + encodeReport(await published()) + ';\n';
}

export function encodeReport(report) {
  const json = JSON.stringify(report, (key, value) => {
    if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('Invalid metric.');
    if (['answer', 'prompt', 'request', 'blocks', 'trials', 'rubric', 'content', 'messages'].includes(key)) {
      throw new Error('Unexpected session data.');
    }
    return value;
  });
  return json;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await writeFile(new URL('../docs/reporter/two-checks-data.js', import.meta.url), await twoChecksScript());
}
