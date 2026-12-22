import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { protocol, source } from '../eval/agent/installed/protocol.mjs';
import { verify } from '../eval/agent/installed/verify.mjs';
import { safeguarded } from '../eval/agent/installed/safeguard.mjs';

export async function installedScript() {
  // No text, task-level records, user data or votes enter the browser.
  const study = await protocol();
  const data = JSON.parse(await source('results.json'));
  const reports = { original: verify(study, data), guarded: await safeguarded(study, data) };
  return 'const installedReport = ' + JSON.stringify(reports) + ';\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await writeFile(new URL('../docs/accept/installed-data.js', import.meta.url), await installedScript());
}
