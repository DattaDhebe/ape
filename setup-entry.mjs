#!/usr/bin/env node
import { parseArgs } from 'node:util';

// Keep the entry points used by frozen trials unchanged. Run the existing
// duplicate check before approved writes as well as during verification.
async function preflight(args) {
  let parsed;
  try {
    parsed = parseArgs({ args, tokens: true, options: {
      target: { type: 'string' }, agent: { type: 'string' }, local: { type: 'boolean' },
      yes: { type: 'boolean' }, verify: { type: 'boolean' },
    } });
  } catch { return []; } // Previews, undo and invalid arguments use the ordinary CLI.
  const { tokens, values } = parsed;
  if (!values.yes || tokens.some(t => t.kind !== 'option') ||
      new Set(tokens.map(t => t.name)).size !== tokens.length) return [];
  const { duplicateRules } = await import('./audit-setup.mjs');
  return duplicateRules(['--check', ...args.filter(a => a !== '--yes' && a !== '--verify')]);
}

const [command, ...args] = process.argv.slice(2);
const duplicates = command === 'setup' && args.includes('--yes') ? await preflight(args) : [];
if (duplicates.length) {
  for (const finding of duplicates) console.error(finding);
  console.error('Setup stopped before writing. Keep one active APE rule per guide.');
  process.exitCode = 1;
} else {
  await import('./ape-entry.mjs');
}
