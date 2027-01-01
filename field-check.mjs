// Source checkout only. Test private wording without installing a hook or
// opening the named table. Never print inputs, selections or parse exceptions.
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { allowed, select as original } from './profiles/row-hook.mjs';
import { select as dispatch } from './profiles/field-hook.mjs';
import { select as parcel } from './profiles/parcel-hook.mjs';

const usage = [
  'node field-check.mjs --file paper.json --key sku --fields dock,bay < samples.jsonl',
  'Use UTF-8 JSON lines with request and expect. Set expect to { "id": "AA-5709", "field": "dock" } or null for a refusal.',
  'Include both lookups and controls. Up to 1,000 distinct requests and 1 MiB.',
  'Only local selector counts are printed. No table access, installation, inference or savings estimates.',
].join('\n');
const limit = 1024 * 1024;
const selectors = { original, dispatch, parcel };
const exact = (o, keys) => o && typeof o === 'object' && !Array.isArray(o) &&
  Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k));

export function checkSamples(schema, samples) {
  if (!allowed(schema) || !Array.isArray(samples) || !samples.length || samples.length > 1000) throw Error('Invalid batch.');
  const seen = new Set();
  const counts = Object.fromEntries(Object.keys(selectors).map(name =>
    [name, { correct: 0, missed: 0, wrong: 0, unwanted: 0 }]));
  let lookups = 0;
  for (const sample of samples) {
    if (!exact(sample, ['request', 'expect'])) throw Error('Invalid row.');
    const { request, expect } = sample;
    if (typeof request !== 'string' || !request.trim() || seen.has(request) ||
        expect !== null && (!exact(expect, ['id', 'field']) || typeof expect.id !== 'string' ||
          !/^[A-Z]{1,6}-[0-9]{1,9}$/.test(expect.id) || !schema.fields.includes(expect.field))) {
      throw Error('Invalid sample.');
    }
    seen.add(request);
    if (expect) lookups++;
    for (const [name, choose] of Object.entries(selectors)) {
      const hit = choose(request, schema);
      if (expect === null) counts[name].unwanted += Number(!!hit);
      else if (!hit) counts[name].missed++;
      else if (hit.id !== expect.id || hit.field !== expect.field) counts[name].wrong++;
      else counts[name].correct++;
    }
  }
  if (!lookups || lookups === samples.length) throw Error('Include lookups and negative controls.');
  return { lookups, controls: samples.length - lookups, counts };
}

async function main() {
  const { tokens, values } = parseArgs({ tokens: true, options: {
    file: { type: 'string' }, key: { type: 'string' }, fields: { type: 'string' },
    help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) return console.log(usage);
  const schema = { file: values.file, key: values.key, fields: values.fields?.split(',') };
  if (tokens.length !== 3 || !allowed(schema) || process.stdin.isTTY) throw Error('Invalid options.');
  const chunks = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    if ((length += chunk.length) > limit) throw Error('Oversized batch.');
    chunks.push(chunk);
  }
  const text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
  const lines = text.trimEnd().split(/\r?\n/);
  if (lines.length > 1000) throw Error('Too many samples.');
  console.log(JSON.stringify(checkSamples(schema, lines.map(line => JSON.parse(line))), null, 2));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try { await main(); }
  catch {
    console.error('Could not check this batch. Check the options and UTF-8 JSON lines. Use --help for the format.');
    process.exitCode = 1;
  }
}
