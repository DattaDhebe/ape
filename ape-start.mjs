#!/usr/bin/env node
import { lstatSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

// The earlier entry point is a pinned input to published comparisons.
const [command, ...args] = process.argv.slice(2);
const setup = command === 'setup';
const opt = '--on-demand';
const help = 'ape setup --on-demand  Preview optional nearby test hints after a source edit. See --on-demand --help.';

function ordinaryTarget() {
  // Refuse overlapping project setups. Let the existing CLI handle its own
  // validation, previews of undo, help and commands unrelated to setup.
  if (!setup || args.some(a => ['--undo', '--help', '-h', '--print'].includes(a))) return;
  try {
    const { values } = parseArgs({ args, strict: false, options: {
      target: { type: 'string' }, agent: { type: 'string' },
    } });
    return resolve(values.target ?? '.');
  } catch { return; }
}

try {
  if (setup && args.includes(opt)) {
    const { setupOnDemand } = await import('./on-demand-setup.mjs');
    const index = args.indexOf(opt);
    setupOnDemand(args.toSpliced(index, 1));
  } else {
    const root = ordinaryTarget();
    if (root && lstatSync(resolve(root, '.ape-on-demand.json'), { throwIfNoEntry: false })) {
      throw new Error('On-demand setup is recorded here. Use setup --on-demand --check or setup --on-demand --undo first.');
    }
    await import('./setup-entry.mjs');
    const showHelp = ['--help', '-h'].includes(command) || setup && args.some(a => ['--help', '-h'].includes(a));
    if (showHelp && !process.exitCode) console.log(help);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
