// Optional text-only comparison. No model request or tokenization of private data.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';

const require = createRequire(import.meta.url);
const codec = require('js-tiktoken').getEncoding('o200k_base');
const read = name => readFileSync(new URL('../../../' + name, import.meta.url), 'utf8');
const guide = read('profiles/coding.md').trim();
const hint = read('scripts/check-nearby.mjs').match(/^const note = '([^']+)';$/m)[1];
for (const [name, body, expected] of [['coding.md', guide, 82], ['.test.js hint', hint, 21]]) {
  const count = codec.encode(body, [], []).length;
  assert.equal(count, expected);
  console.log(name, Buffer.byteLength(body), 'bytes,', count, 'standalone o200k_base tokens');
}
