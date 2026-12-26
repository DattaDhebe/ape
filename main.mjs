#!/usr/bin/env node
// Retain the earlier entry point for replaying the frozen comparisons.
const [command, ...args] = process.argv.slice(2);
let handled = false;
if (['defer', 'setup', 'scope'].includes(command)) {
  const { handle } = await import('./defer.mjs');
  handled = handle(command, args);
}
if (!handled) {
  await import('./entry.mjs');
  if (!process.exitCode && ['--help', '-h'].includes(command)) {
    console.log('ape defer --help   Move selected examples out of a long project guide.');
  }
}
