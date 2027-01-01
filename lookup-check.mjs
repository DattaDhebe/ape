import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { installLookup } from './profiles/lookup-reference.mjs';

const caution = 'Offline preview only. Guide bytes do not measure token or cost savings.';
const help = `node lookup-check.mjs --sample | --check | --help
Pipe UTF-8 to stdin (up to 1 MiB). No client starts and no files change.
--sample  One line about the synthetic club handbook. Try
          What is the exact junior league registration code for Elm Chess Club?
--check   One JSON object with guide, reference and cases. For example
{
  "guide": "Keep this rule.\\n## Pine Hill\\nCode PH.\\n## West Bay\\nCode WB.",
  "reference": "## Pine Hill\\nCode PH.\\n## West Bay\\nCode WB.",
  "cases": [
    {"request":"Exact code for Pine Hill?","keep":"Pine Hill"},
    {"request":"Compare both codes.","keep":null}
  ]
}
Use the full guide (up to 32768 bytes) and its literal, independent appendix
of 2 to 16 entries with unique first words. Use the exact heading without
"## " for keep, or null for a full-guide control. Supply 1 to 100 cases.
Requests can contain up to 1200 characters. Case numbers start at 1.
Exit codes are 0 for a match, 1 for mismatches and 2 for invalid input or errors.
${caution}`;

function requireValid(condition) {
  if (!condition) throw new Error();
}

async function stdin() {
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    requireValid(size <= 1024 * 1024);
    chunks.push(chunk);
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
}

// Build the expected bytes directly from heading offsets, independently of
// the selector. Preserve the original line endings and both surrounding rules.
function entries(guide, reference) {
  requireValid(typeof guide === 'string' && guide.isWellFormed() && Buffer.byteLength(guide) <= 32768 &&
    typeof reference === 'string' && reference.isWellFormed() && reference);
  const [before, after, extra] = guide.split(reference);
  const nl = guide.includes('\r\n') ? '\r\n' : '\n';
  requireValid(after !== undefined && extra === undefined && (!before || before.endsWith(nl)) &&
    (!after || reference.endsWith(nl) || after.startsWith(nl)) && !/[\r\n]/.test(guide.replaceAll(nl, '')) &&
    !/(?:\x60\x60\x60|~~~|<!--|-->)/.test(guide));
  const headings = [...reference.matchAll(/^## (\p{Script=Latin}{2,32}(?: \p{Script=Latin}{2,32}){1,5})\r?$/gmu)];
  requireValid(headings.length >= 2 && headings.length <= 16 && headings[0].index === 0);
  const expected = new Map(), firstWords = new Set();
  const normalize = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const titles = headings.map(h => normalize(h[1]));
  for (const [i, heading] of headings.entries()) {
    const title = heading[1];
    const first = titles[i].split(' ')[0];
    const entry = reference.slice(heading.index, headings[i + 1]?.index);
    const body = entry.split(nl).slice(1);
    requireValid(!firstWords.has(first) && body.some(Boolean) &&
      body.every(line => !line || (/^[\p{L}\d]/u.test(line) && !/[#<>@\x00-\x1f\x60~\p{Cf}\p{Zl}\p{Zp}]/u.test(line))) &&
      !titles.some((other, j) => j !== i && normalize(entry).includes(other)));
    firstWords.add(first);
    expected.set(title, Buffer.from(before + entry + after));
  }
  return expected;
}

const digest = text => createHash('sha256').update(text).digest('hex');
function preview(guide, reference, requests) {
  const approval = { guide: digest(guide), reference: digest(reference) };
  const adapters = ['codex', 'claude'].map(agent => installLookup({ agent, guide, reference, approval }));
  try {
    return requests.map(request => {
      const [a, b] = adapters.map(adapter => adapter.preview(request));
      requireValid(a === b);
      return Buffer.from(a);
    });
  } finally {
    for (const adapter of adapters) adapter.undo();
  }
}

const validRequest = s => typeof s === 'string' && s.isWellFormed() && s.trim() && s.length <= 1200;
const byteReport = (before, after) => `Guide UTF-8 bytes before ${before}, after ${after}\n${caution}`;

async function sample(text) {
  const request = text.replace(/\r?\n$/, '');
  requireValid(validRequest(request) && !/[\r\n\u2028\u2029]/.test(request));
  const guide = await readFile(new URL('./eval/agent/clubs/handbook.md', import.meta.url), 'utf8');
  const [result] = preview(guide, guide, [request]);
  console.log(result.equals(Buffer.from(guide)) ? 'Full guide' : 'One entry');
  console.log(byteReport(Buffer.byteLength(guide), result.length));
}

function check(text) {
  const input = JSON.parse(text);
  const { guide, reference, cases } = input;
  requireValid(Object.keys(input).length === 3 && Array.isArray(cases) && cases.length >= 1 && cases.length <= 100);
  // JSON.parse collapses duplicate keys. Count members outside strings too.
  requireValid(text.replace(/"(?:[^"\\]|\\.)*"/g, '').split(':').length - 1 === 3 + 2 * cases.length);
  const expected = entries(guide, reference);
  for (const item of cases) {
    requireValid(Object.keys(item).length === 2 && validRequest(item.request) &&
      (item.keep === null || expected.has(item.keep)));
  }
  const full = Buffer.from(guide), controls = [], incorrect = [], missed = [];
  const results = preview(guide, reference, cases.map(item => item.request));
  let after = 0;
  for (const [i, result] of results.entries()) {
    const { keep } = cases[i];
    if (keep === null) controls.push(i + 1);
    if (!result.equals(keep === null ? full : expected.get(keep))) {
      (result.equals(full) ? missed : incorrect).push(i + 1);
    }
    after += result.length;
  }
  console.log(`Matched ${cases.length - incorrect.length - missed.length} of ${cases.length}`);
  for (const [label, ids] of [['Full-guide controls', controls], ['Incorrect selections', incorrect], ['Missed lookups', missed]]) {
    console.log(`${label} ${ids.length}` + (ids.length ? ` (cases ${ids.join(', ')})` : ''));
  }
  console.log(byteReport(full.length * cases.length, after));
  if (incorrect.length || missed.length) process.exitCode = 1;
}

try {
  const [mode] = process.argv.slice(2);
  requireValid(process.argv.length === 3 && ['--help', '--sample', '--check'].includes(mode));
  if (mode === '--help') console.log(help);
  if (mode === '--sample') await sample(await stdin());
  if (mode === '--check') check(await stdin());
} catch {
  // Parser exceptions can contain private excerpts and paths.
  console.error('Could not run the preview. See node lookup-check.mjs --help.');
  process.exitCode = 2;
}
