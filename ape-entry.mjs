#!/usr/bin/env node
// Keep the installer dispatch in ape-cli.mjs intact for frozen comparisons.
if (process.argv[2] === 'savings') {
  try {
    const { savings } = await import('./savings/cli.mjs');
    await savings(process.argv.slice(3));
  } catch (error) {
    console.error(error.message.startsWith('Usage:') || error.message.startsWith('Expected four') ?
      error.message : 'Savings unavailable. Check the arguments and private local storage. See ape savings --help.');
    process.exitCode = 2;
  }
} else {
  await import('./ape-cli.mjs');
  if (!process.exitCode && process.stderr.isTTY && process.argv[2] === 'setup' &&
      process.argv.includes('--yes') && !process.argv.some(a => ['--undo', '--dry-run', '--help', '-h'].includes(a))) {
    console.error('Live savings · in the project folder run ape savings enable, then ape savings --live.');
  }
  if (process.argv.length === 3 && ['-h', '--help'].includes(process.argv[2])) {
    console.log('ape savings --help  Live session, weekly and monthly token and cost estimates.');
  }
}
