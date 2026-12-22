import { pathToFileURL } from 'node:url';
import { matches } from '../eval/run.mjs';
import { protocol, readBlock } from '../eval/agent/rows/run.mjs';
import { delivery } from '../eval/agent/rows/attachment.mjs';
import { acceptJSON, objectShape } from '../profiles/accept.mjs';

// Input sizes concern only the synthetic attachments, excluding every
// instruction, model reply and tool call. They cannot establish savings.
export function attachmentBytes(study) {
  const out = {};
  for (const item of study.items) {
    const kind = item.id.endsWith('-04') ? 'nested' : item.id.endsWith('-02') ? 'minified' : 'pretty';
    const after = delivery(item, 'optimized').request.slice(item.prefix.length);
    for (const key of [kind, 'all']) {
      const record = out[key] ??= { attachments: 0, records: 0, original: 0, minified: 0, compact: 0 };
      record.attachments++;
      record.records += item.data.length;
      record.original += Buffer.byteLength(item.raw);
      record.minified += Buffer.byteLength(JSON.stringify(item.data));
      record.compact += Buffer.byteLength(after);
    }
  }
  return out;
}

// Additional check only. The frozen scorer uses parsed JSON equality.
// A duplicate key or a rounded decimal could otherwise escape detection.
function schema(expected) {
  const spec = Object.entries(expected).map(([key, value]) =>
    key + ':' + (typeof value === 'number' ? 'integer' : typeof value)).join(',');
  return objectShape(spec);
}

export function strictCheck(expected, answer) {
  if (!matches(answer, expected)) return 'miss';
  return schema(expected)(answer) ? 'confirmed' : 'discrepancy';
}

export function diagnose(expected, answer) {
  const result = acceptJSON(answer, schema(expected));
  if (!result.accepted) return 'other';
  if (matches(result.text, expected)) return result.changed ? 'fenceOnly' : 'confirmed';
  return result.changed ? 'fencedWrong' : 'typedWrong';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = await protocol();
  console.table(attachmentBytes(study));
  if (process.argv[2] === '--private') {
    const counts = { confirmed: 0, discrepancy: 0, miss: 0 };
    const details = {};
    for (const block of study.blocks) {
      const { trials } = await readBlock(study, block);
      for (const trial of trials) {
        const item = study.items.find(t => t.id === trial.id);
        if (item.workload !== 'extraction') continue;
        const view = details[block.agent + ' ' + block.arm] ??=
          { confirmed: 0, fenceOnly: 0, typedWrong: 0, fencedWrong: 0, other: 0 };
        view[trial.status === 'complete' ? diagnose(item.expected, trial.answer) : 'other']++;
        counts[trial.status === 'complete' ? strictCheck(item.expected, trial.answer) : 'miss']++;
      }
    }
    console.log('Private extraction checks', counts);
    console.table(details);
  }
}
