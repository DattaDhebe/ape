#!/usr/bin/env node
const args = process.argv.slice(2);
if (args[0] === 'run') {
  const { runProject } = await import('./proof-run.mjs');
  process.exitCode = await runProject(args.slice(1));
} else {
  const { main } = await import('./examples/proof.mjs');
  process.exitCode = await main(args);
  if (args.length === 1 && ['-h', '--help'].includes(args[0])) {
    console.log('\nFor one trusted local program and Node test, see ape-proof run --help.');
  }
}
