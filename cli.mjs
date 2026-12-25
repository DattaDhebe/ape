#!/usr/bin/env node
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';

// Ask before planning so an interactive choice takes the same inheritance
// path as --agent. Keep the original CLI intact for frozen study replays.
async function choose(args) {
  if (!process.stdin.isTTY || !process.stderr.isTTY) return;
  let parsed;
  try {
    parsed = parseArgs({ args, tokens: true, options: { target: { type: 'string' } } });
  } catch { return; } // Explicit choices, previews, undo, checks and help go straight through.
  if (parsed.tokens.some(t => t.kind !== 'option') || parsed.tokens.length > 1 ||
      (parsed.values.target !== undefined && !parsed.values.target.trim())) return;
  const terminal = createInterface({ input: process.stdin, output: process.stderr, historySize: 0 });
  const cancel = new AbortController();
  terminal.once('close', () => cancel.abort());
  try {
    const pick = await terminal.question(
      'Choose all, both, codex, claude, gemini, copilot, cursor, windsurf, cline, opencode, agents [all] ',
      { signal: cancel.signal });
    return pick.trim().toLowerCase() || 'all';
  } catch (error) {
    if (!cancel.signal.aborted) throw error;
    process.exitCode = 1;
  } finally {
    terminal.close();
  }
}

let inherited = false;
if (process.argv[2] === 'setup' && !process.argv.slice(3).some(a => ['--help', '-h', '--print', '--undo'].includes(a))) {
  const { withinScope } = await import('./scope.mjs');
  if (withinScope(process.argv.slice(3))) {
    console.error('This project has a scoped setup. Run ape scope --check at the Git root. ' +
      'Use ape scope --undo there before switching to ordinary setup.');
    process.exitCode = 1;
  }
}
if (process.argv[2] === 'setup' && !process.exitCode) {
  const agent = await choose(process.argv.slice(3));
  if (agent) process.argv.splice(3, 0, '--agent=' + agent);
  const { setupPlan } = await import('./nested-setup.mjs');
  const { findings, parent } = setupPlan(process.argv.slice(3));
  for (const { message, block } of findings) {
    console.error(message);
    if (block) process.exitCode = 1;
  }
  if (process.argv.includes('--check')) {
    const { duplicateRules } = await import('./audit-setup.mjs');
    const duplicates = duplicateRules(process.argv.slice(3));
    if (duplicates.length) {
      for (const finding of duplicates) console.error(finding);
      console.error('Keep one active APE rule per guide. Review any local edits before removing a copy.');
      process.exitCode = 1;
    }
  }
  if (parent && !process.exitCode) {
    console.log('Reusing a verified parent folder rule for ' + parent.reused.join(' and ') + '.\n' +
      'Check the active rules in a fresh agent session. Use --local for a separate setup.');
    if (parent.args) process.argv = [...process.argv.slice(0, 3), ...parent.args];
    else inherited = true;
  }
}
if (process.argv[2] === 'scope') {
  const { scope } = await import('./scope.mjs');
  scope(process.argv.slice(3));
} else if (process.argv[2] === 'accept') {
  // The original dispatcher and shape-only validator are pinned by studies.
  try {
    const { acceptCommand } = await import('./accept-command.mjs');
    await acceptCommand(process.argv.slice(3));
  } catch {
    process.exitCode = 2;
    console.error('Unable to check the reply. Use the original fallback.');
  }
} else if (!process.exitCode && !inherited) await import('./ape.mjs');
if (!process.exitCode && process.argv[2] === 'setup' && process.argv.slice(3).some(a => a === '--help' || a === '-h')) {
  console.log('The same choices can reuse a direct rule in a parent folder below the Git root.');
}
if (!process.exitCode && ['--help', '-h'].includes(process.argv.at(-1)) &&
    (process.argv.length === 3 || process.argv[2] === 'setup')) {
  console.log('For optional folder references in an existing guide, see ape scope --help.');
}
