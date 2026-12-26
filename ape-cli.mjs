#!/usr/bin/env node
// Preserve the installer entry point used for the on-demand guide study.
const command = process.argv[2];
if (command === 'fields' || command === 'proof') {
  process.argv.splice(2, 1);
  if (command === 'fields') await import('./fields.mjs');
  else await import('./proof.mjs');
} else {
  await import('./main.mjs');
  if (!process.exitCode && ['-h', '--help'].includes(command)) {
    console.log('ape fields --help  Copy exact fields from approved local JSON files.');
    console.log('ape proof --help   Check a repair before and after an edit.');
  }
}
