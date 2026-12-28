import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { replay } from './run.mjs';

export const modes = ['focused', 'both', 'installed'];

export function summary(rows) {
  return Object.fromEntries(modes.map(key => {
    const total = fn => rows.reduce((n, r) => n + Number(fn(r)), 0);
    return [key, {
      passed: total(r => r[key]),
      falsePass: total(r => r[key] && !r.independent),
      falseReject: total(r => !r[key] && r.independent),
      bytes: total(r => r.bytes[key]),
      tokens: rows.every(r => r.tokens) ? total(r => r.tokens[key]) : null,
    }];
  }));
}

export function measure(rows, tokenizer) {
  const keys = new Set();
  for (const language of ['en', 'es', 'fr']) {
    for (const revision of ['subject', 'reference', '1', '2', '3', '4']) keys.add(language + revision);
  }
  const measured = rows.map(r => {
    assert.ok(keys.delete(r.language + r.revision));
    const { language, revision, independent, focused, both, installed, ranExtra } = r;
    const row = { language, revision, independent, focused, both, installed, ranExtra };
    for (const value of [independent, focused, both, installed, ranExtra]) assert.equal(typeof value, 'boolean');
    assert.equal(ranExtra, focused);
    assert.equal(installed, both);
    assert.ok(!installed || focused);
    const count = fn => Object.fromEntries(modes.map(k => [k, fn(r[k + 'Text'])]));
    row.bytes = count(s => Buffer.byteLength(s));
    if (tokenizer) row.tokens = count(s => tokenizer.encode(s).length);
    return row;
  });
  assert.equal(keys.size, 0);
  return measured;
}

// Keep the tokenizer optional and outside the installed CLI.
export function encoding(folder) {
  const path = resolve(folder, 'node_modules/js-tiktoken');
  const pkg = JSON.parse(readFileSync(resolve(path, 'package.json'), 'utf8'));
  assert.equal(pkg.name, 'js-tiktoken');
  assert.equal(pkg.version, '1.0.21');
  return createRequire(import.meta.url)(path).getEncoding('o200k_base');
}

export async function compare(tokenizer) {
  const first = await replay();
  const second = await replay();
  assert.deepEqual(measure(first, tokenizer), measure(second, tokenizer), 'Repeats differed.');
  return measure(first, tokenizer);
}
