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

if (process.argv[2] === 'setup') {
  const agent = await choose(process.argv.slice(3));
  if (agent) process.argv.splice(3, 0, '--agent=' + agent);
  const { setupFindings } = await import('./nested-setup.mjs');
  for (const { message, block } of setupFindings(process.argv.slice(3))) {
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
}
if (!process.exitCode) await import('./ape.mjs');
