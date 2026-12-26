#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { repairProof } from '../profiles/repair-proof.mjs';

const usage = 'Usage: ape-proof [--manual] [--fail]';
const help = `${usage}

Try one repair in memory. No project files, models or external commands are used.
By default the host runs the missing checks and prints the results at completion.

  --manual  Have the simulated agent request both checks. The host reuses them.
  --fail    Break the repeat count. The final check fails and the exercise exits 1.
  --help    Show this help.

To integrate repairProof from profiles/repair-proof.mjs, supply a trusted
revision fingerprint and an approved test runner. Wrap authorized edits in
save(), wrap requested tests in manual() and call finish(true) once after
normal completion. Display the receipt separately from the agent's reply.`;

async function exercise(manual, fail) {
  const expected = { minutes: 15, repeats: 3 };
  let settings = { minutes: 10, repeats: 3 };
  let runs = 0;
  function check() {
    runs++;
    const passed = Number(settings.minutes === expected.minutes) + Number(settings.repeats === expected.repeats);
    return { total: 2, passed, failed: 2 - passed, skipped: 0, cancelled: 0, todo: 0 };
  }
  const turn = repairProof({
    approved: true, before: true, check,
    revision: () => createHash('sha256').update(JSON.stringify([expected, settings])).digest('hex'),
  });
  async function requestedCheck() {
    const { counts } = await turn.manual(() => ({ counts: check() }));
    console.log(counts.passed + ' passed, ' + counts.failed + ' failed.');
  }

  console.log('In-memory exercise · reminders.json');
  console.log('Set the reminder to 15 minutes, keep 3 repeats and test before and after the edit.');
  console.log('\nTool results seen by the simulated agent');
  console.log(JSON.stringify(settings));
  if (manual) await requestedCheck();
  const reply = await turn.save(() => {
    settings = { minutes: 15, repeats: fail ? 2 : 3 };
    return 'Saved.';
  });
  console.log(reply);
  if (manual) await requestedCheck();

  const receipt = await turn.finish(true);
  console.log('\nTerminal receipt');
  console.log(receipt?.text ?? 'Verification unavailable.');
  console.log('Final settings ' + JSON.stringify(settings));
  console.log('Test runs ' + runs);
  return receipt?.before && receipt.after?.counts.passed === 2 ? 0 : 1;
}

export async function main(args) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) {
    console.log(help);
    return 0;
  }
  if (args.some(arg => !['--manual', '--fail'].includes(arg)) || new Set(args).size !== args.length) {
    console.error(usage);
    return 2;
  }
  return exercise(args.includes('--manual'), args.includes('--fail'));
}

function entry() {
  if (typeof import.meta.main === 'boolean') return import.meta.main;
  try { return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href; }
  catch { return false; }
}

if (entry()) process.exitCode = await main(process.argv.slice(2));
