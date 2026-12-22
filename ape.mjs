#!/usr/bin/env node
import { isUtf8 } from 'node:buffer';

const usage = `Usage: ape accept --json name:string,count:integer,open:boolean

Pipe only the agent's complete final reply as UTF-8 (up to 64 KiB).
List every required field and its type (string, integer or boolean).
Checks the shape of one flat JSON object. Verify its values separately.

Exit 0 writes the accepted text, removing a single Markdown fence if needed.
Exit 1 declines the reply. Exit 2 indicates invalid usage or a processing error.
Keep the original reply for your usual fallback on any nonzero exit.`;

async function readReply() {
  const buffer = Buffer.allocUnsafe(65536);
  let size = 0;
  for await (const chunk of process.stdin) {
    if (size + chunk.length > buffer.length) return null;
    size += chunk.copy(buffer, size);
  }
  const bytes = buffer.subarray(0, size);
  // Leave any BOM in the text so the validator sees the original input.
  return isUtf8(bytes) ? bytes.toString('utf8') : null;
}

async function accept(args) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) return console.log(usage);
  const { objectShape, acceptJSON } = await import('./profiles/accept.mjs');
  let validate;
  try {
    if (args.length === 2 && args[0] === '--json') validate = objectShape(args[1]);
  } catch {
    // Never echo the supplied specification or reply in diagnostics.
  }
  if (!validate) {
    process.exitCode = 2;
    return console.error(usage);
  }
  const reply = await readReply();
  const result = reply === null ? null : acceptJSON(reply, validate);
  if (!result?.accepted) {
    process.exitCode = 1;
    return console.error('Reply declined. Use the original fallback.');
  }
  process.stdout.write(result.text);
}

if (process.argv[2] === 'setup') {
  const { planSetup, help } = await import('./inherit.mjs');
  const plan = planSetup(process.argv.slice(3));
  if (plan.reused) {
    console.log('Reusing the Git root coding rule for ' + plan.reused.join(' and ') + '.\n' +
      'Check the active rules in a fresh agent session. Use --local for a separate setup.');
  }
  if (plan.args) {
    process.argv = [...process.argv.slice(0, 3), ...plan.args];
    await import('./install.mjs');
    if (plan.help) console.log(help);
  }
} else if (process.argv[2] === 'rows') {
  try {
    const { runRows } = await import('./rows.mjs');
    await runRows(process.argv.slice(3));
  } catch {
    process.exitCode = 2;
    console.error('Cannot process the attachment. Discard any partial output and keep the original.');
  }
} else if (process.argv[2] === 'reporter') {
  try {
    const { setupReporter } = await import('./reporter-setup.mjs');
    await setupReporter(process.argv.slice(3));
  } catch (error) {
    process.exitCode = 2;
    console.error(error.message);
  }
} else if (process.argv[2] === 'accept') {
  try {
    await accept(process.argv.slice(3));
  } catch {
    process.exitCode = 2;
    console.error('Unable to check the reply. Use the original fallback.');
  }
} else {
  await import('./install.mjs');
  if (process.argv.length === 3 && ['--help', '-h'].includes(process.argv[2])) {
    console.log('\nCheck a final reply before retrying with ape accept --json name:string,count:integer.\n' +
      'Use ape accept --help for the required fields and exit codes.\n' +
      'Preview shorter Node.js test reports with ape reporter. See ape reporter --help for setup and undo.\n' +
      'Try a reversible data attachment filter with ape rows --help.');
  }
}
