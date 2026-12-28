import { publish } from '../suite-feedback/publish.mjs';
import { record } from '../suite-feedback/report.mjs';
import { protocol, source, readBlock } from './run.mjs';
import { summarize } from './summary.mjs';
import { supplementalBlock } from './supplement.mjs';

const option = process.argv[3];
if (option && option !== '--supplement') throw Error('Unexpected collection option.');
await publish(process.argv[2], 'tool-guide', import.meta.url, {
  protocol, source, readBlock: option ? supplementalBlock : readBlock, record, summarize,
});
