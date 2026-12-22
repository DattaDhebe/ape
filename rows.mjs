// Import from agent-prompt-engineer/rows.mjs once at a host's data
// attachment boundary. Only the CLI touches standard input and output.
import { compactRows, restoreRows, maxBytes } from './docs/rows/codec.mjs';
export { compactRows, restoreRows, maxBytes };

const help = `Usage: ape rows [--strict | --restore]

Experimental local filter for an approved JSON data attachment. Pipe one
array of records as UTF-8. Never pipe a request, source code or instructions.
Keep the original if the task depends on the literal JSON format.

Default: write a smaller reversible table or pass the original bytes through.
Only flat records with the same ordered fields up to 256 KiB can change.
--strict: write only a new, smaller table. Keep the original on failure.
--restore: recover the original bytes from a known successful conversion.
Neither mode authenticates data. A modified table can yield modified values.
These flags exit 1 with empty stdout on refusal. Processing errors exit 2.

Use separate input and output files. Keep the original and check accuracy.
A smaller attachment does not guarantee a lower bill or a correct answer.`;

export async function runRows(args) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) return console.log(help);
  const restore = args.length === 1 && args[0] === '--restore';
  const strict = args.length === 1 && args[0] === '--strict';
  if ((args.length && !restore && !strict) || process.stdin.isTTY) {
    process.exitCode = 2;
    return console.error(help);
  }
  const { isUtf8 } = await import('node:buffer');
  const { pipeline } = await import('node:stream/promises');
  await pipeline(process.stdin, async function* (stream) {
    const parts = [];
    let total = 0;
    for await (const part of stream) {
      total += part.length;
      if (total <= maxBytes) parts.push(part);
      else if (!restore && !strict) {
        // No conversion can succeed past this point. Pass through the
        // entire input, even if the first chunk exceeded the limit.
        yield* parts;
        parts.length = 0;
        yield part;
      }
    }
    if (total > maxBytes && !restore && !strict) return;
    const bytes = Buffer.concat(parts);
    const text = total <= maxBytes && isUtf8(bytes) ? bytes.toString('utf8') : null;
    const output = text === null ? null : restore ? restoreRows(text) : compactRows(text);
    if (output === null || strict && output === text) {
      if (restore || strict) process.exitCode = 1;
      else yield bytes;
    } else yield output;
  }, process.stdout);
}
