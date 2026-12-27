export { requestRead } from '../first-read/dispatch.mjs';
import { openingRead } from '../../../profiles/opening-read.mjs';

// The fixture's whole public file set is approved for local reads. No task
// ID, workload, target, answer, file text or hidden test enters selection.
export function select(request, files) {
  return openingRead(request, { approved: true, files: Object.entries(files)
    .map(([path, body]) => ({ path, bytes: Buffer.byteLength(body), whole: true })) });
}
