import { publish } from '../suite-feedback/publish.mjs';
import { record } from '../suite-feedback/report.mjs';
import { protocol, source, readBlock } from './run.mjs';
import { summarize } from './summary.mjs';

await publish(process.argv[2], 'workbench-role', import.meta.url,
  { protocol, source, readBlock, record, summarize });
