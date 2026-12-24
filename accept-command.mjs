import { isUtf8 } from 'node:buffer';
import { acceptJSON } from './profiles/accept.mjs';
import { checkedShape } from './profiles/value-check.mjs';

const help = `Usage: ape accept --json "name:string,count:integer,open:boolean"
       ape accept --json "start:time,queue:enum/billing/login/other"

Pipe only the agent's complete final reply as UTF-8 (up to 64 KiB).
Require 1 to 16 fields in one flat object. A time is a 24-hour HH:MM string.
An enum lists 2 to 32 distinct, case-sensitive labels separated by /.
Use ASCII letters, digits, underscores or hyphens and start with a letter.
Keep labels to 64 characters and the field list to 1,200. Verify the facts separately.

Exit 0 writes accepted JSON, removing one Markdown fence if necessary.
Exit 1 declines the reply. Exit 2 indicates a usage or processing error.
Keep the original reply for your usual fallback on any nonzero exit.`;

async function readReply() {
  const buffer = Buffer.allocUnsafe(65536);
  let used = 0;
  for await (const chunk of process.stdin) {
    if (chunk.length > buffer.length - used) return null;
    used += chunk.copy(buffer, used);
  }
  const data = buffer.subarray(0, used);
  return isUtf8(data) ? data.toString('utf8') : null;
}

export async function acceptCommand(args) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) return console.log(help);
  let validate;
  try {
    if (args.length === 2 && args[0] === '--json') validate = checkedShape(args[1]);
  } catch {
    // Never include the supplied field names, labels or reply in an error.
  }
  if (!validate) {
    process.exitCode = 2;
    return console.error(help);
  }
  const result = acceptJSON(await readReply(), validate);
  if (!result.accepted) {
    process.exitCode = 1;
    return console.error('Reply declined. Use the original fallback.');
  }
  process.stdout.write(result.text);
}
