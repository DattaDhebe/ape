import { pathToFileURL } from 'node:url';
import { publish } from './publish.mjs';
import { protocol, source, readBlock } from './run.mjs';
import { record } from './report.mjs';
import { summarize } from './summary.mjs';

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await publish(process.argv[2], 'suite-feedback', import.meta.url, { protocol, source, readBlock, record, summarize });
}
