#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

// Keep the installer and the check identical to the separate commands,
// including their independent reads of project files and parent rules.
const usage = 'ape setup [--agent NAME] [--target DIR] [--local] --yes --verify';
const cli = fileURLToPath(new URL('./cli.mjs', import.meta.url));

function approved(args) {
  try {
    const { values, tokens } = parseArgs({ args, tokens: true, options: {
      agent: { type: 'string', default: 'all' }, target: { type: 'string', default: '.' },
      local: { type: 'boolean' }, yes: { type: 'boolean' }, verify: { type: 'boolean' },
    } });
    if (!values.yes || !values.verify || !values.target.trim() ||
        (values.local && !['codex', 'claude', 'both'].includes(values.agent)) ||
        tokens.some(token => token.kind !== 'option') ||
        new Set(tokens.map(token => token.name)).size !== tokens.length) return;
    return values;
  } catch { /* Any unsupported option or missing argument prevents both commands. */ }
}

function applyAndCheck(args) {
  const options = approved(args);
  if (!options) {
    console.error(usage);
    return 1;
  }
  const common = [cli, 'setup', '--agent=' + options.agent, '--target=' + options.target];
  if (options.local) common.push('--local');
  let previous, inherited;
  for (const flag of ['--yes', '--check']) {
    const result = spawnSync(process.execPath, [...common, flag], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
    });
    if (result.stderr && result.stderr !== previous) process.stderr.write(result.stderr);
    if (result.error || result.status !== 0) {
      if (result.error) console.error(result.error.message);
      if (result.signal) console.error('Setup interrupted by', result.signal);
      if (flag === '--check') {
        console.error('Setup ran but verification failed. Project files may have changed. Review them before retrying.');
      }
      return result.status || 1;
    }
    previous = result.stderr;
    // A project can be ready without a local copy. Keep the check's
    // inheritance notice so users know where those instructions live.
    if (flag === '--check') inherited = result.stdout.match(/^Reusing [^\r\n]+/m)?.[0];
  }
  if (inherited) console.log(inherited);
  console.log('Project files verified for ' + options.agent + ' in ' + resolve(options.target) +
    '. Start a fresh agent session.');
  return 0;
}

const [command, ...args] = process.argv.slice(2);
if (command === 'setup' && args.includes('--verify')) {
  process.exitCode = applyAndCheck(args);
} else {
  await import('./cli.mjs');
  if (!process.exitCode && (command === 'setup' || process.argv.length === 3) &&
      ['--help', '-h'].includes(process.argv.at(-1))) {
    console.log(usage + '\nAfter approving the preview, use --yes --verify to apply and check the project files together.');
  }
}
