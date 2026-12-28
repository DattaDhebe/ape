import { pathToFileURL } from 'node:url';
import { publish } from '../suite-feedback/publish.mjs';
import { protocol, source, readBlock } from './run.mjs';
import { record } from './verify.mjs';
import { summarize } from './summary.mjs';

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await publish(process.argv[2], 'after-edit', import.meta.url, { protocol, source, readBlock, record, summarize });
}
