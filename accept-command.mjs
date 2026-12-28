import { isUtf8 } from 'node:buffer';
import { acceptJSON } from './profiles/accept.mjs';
import { oneObject } from './profiles/installed-json.mjs';
import { wordCheck } from './profiles/accept-words.mjs';
import { checkedShape } from './profiles/value-check.mjs';
import { literalCheck } from './profiles/accept-literal.mjs';

const help = `Usage: ape accept --json "name:string,count:integer,open:boolean"
       ape accept --json "start:time,queue:enum/billing/login/other"
       ape accept --object
       ape accept --label "code/infra/review"
       ape accept --id "DX-/4/NONE"
       ape accept --words 25-35

Pipe only the agent's complete final reply as UTF-8 (up to 64 KiB).
Use --object only if your application already requires one JSON object.
Nested objects are allowed. Check the fields and values before skipping a retry.
Use --label for 2 to 32 unique case-sensitive labels separated by / (1,200 characters total).
Start each with a letter. Up to 64 letters, marks, numbers, underscores or hyphens.
Use --id for a prefix ending in -, 1 to 16 digits and an absent value separated by /.
Use uppercase ASCII letters followed by uppercase letters or digits for the prefix
(up to 12 before the dash) and absent value (up to 24, underscores also allowed).
For --words, give an inclusive minimum-maximum from 1 to 10000.
Count whitespace-separated pieces containing a letter or number.
For --json, require 1 to 16 fields in one flat object. A time is a 24-hour HH:MM string.
An enum lists 2 to 32 distinct, case-sensitive labels separated by /.
Use ASCII letters, digits, underscores or hyphens and start with a letter.
Keep labels to 64 characters and the field list to 1,200. Verify the facts separately.

Exit 0 accepts the reply. --json and --object can remove one Markdown fence.
--label and --id return just the literal after removing surrounding ASCII whitespace
and at most one inline code, bold or plain/text code fence wrapper.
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
    if (args.length === 1 && args[0] === '--object') validate = text => acceptJSON(text, oneObject);
    if (args.length === 2 && args[0] === '--json') {
      const shape = checkedShape(args[1]);
      validate = text => acceptJSON(text, shape);
    }
    if (args.length === 2 && args[0] === '--words') validate = wordCheck(args[1]);
    if (args.length === 2 && ['--label', '--id'].includes(args[0])) validate = literalCheck(...args);
  } catch {
    // Never include the supplied field names, labels or reply in an error.
  }
  if (!validate) {
    process.exitCode = 2;
    return console.error(help);
  }
  const result = validate(await readReply());
  if (!result.accepted) {
    process.exitCode = 1;
    return console.error(result.reason ?? 'Reply declined. Use the original fallback.');
  }
  process.stdout.write(result.text);
}
