import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { crc32 } from 'node:zlib';
import { bundle } from '../scripts/bundle.mjs';
import { releaseAssets } from '../scripts/release-assets.mjs';

const source = file => new URL('../' + file, import.meta.url);
const read = file => readFileSync(source(file));

// The browser stores uncompressed UTF-8 entries. Check both the release paths
// and the source bytes, including licenses and the nested agent manifest.
function checkArchive(zip, entries) {
  let offset = 0;
  for (const [name, file] of Object.entries(entries)) {
    assert.equal(zip.readUInt32LE(offset), 0x04034b50);
    assert.equal(zip.readUInt16LE(offset + 8), 0);
    const bytes = read(file);
    assert.equal(zip.readUInt32LE(offset + 14), crc32(bytes));
    assert.equal(zip.readUInt32LE(offset + 18), bytes.length);
    const start = offset + 30;
    const end = start + zip.readUInt16LE(offset + 26);
    assert.equal(zip.toString('utf8', start, end), name);
    offset = end + bytes.length;
    assert.deepEqual(zip.subarray(end, offset), bytes);
  }
  assert.equal(zip.readUInt32LE(offset), 0x02014b50);
  assert.equal(zip.readUInt16LE(zip.length - 12), Object.keys(entries).length);
}

test('release archives preserve the published installation paths and public file contents', () => {
  const files = releaseAssets();
  checkArchive(files.get('agent-instructions.zip'), {
    'AGENTS.md': 'AGENTS.md',
    'CLAUDE.md': 'CLAUDE.md',
    'GEMINI.md': 'GEMINI.md',
    'agent-prompt-engineer-LICENSE.txt': 'LICENSE',
  });
  checkArchive(files.get('agent-prompt-engineer.zip'), {
    'agent-prompt-engineer/SKILL.md': 'skills/agent-prompt-engineer/SKILL.md',
    'agent-prompt-engineer/LICENSE': 'skills/agent-prompt-engineer/LICENSE',
    'agent-prompt-engineer/agents/openai.yaml': 'skills/agent-prompt-engineer/agents/openai.yaml',
  });
  assert.deepEqual(files.get('AGENTS.md'), read('AGENTS.md'));
  assert.deepEqual(files.get('save-button.zip'), read('docs/save-button.zip'));
  assert.equal(files.get('prompt-workbench.html').toString(), bundle());
});

test('the release manifest covers every public download once and reproduces byte for byte', () => {
  const files = releaseAssets();
  assert.deepEqual(releaseAssets(), files);
  const names = ['AGENTS.md', 'agent-instructions.zip', 'agent-prompt-engineer.zip',
    'prompt-workbench.html', 'save-button.zip'];
  for (const name of ['feedback.csv', 'clients.csv']) {
    const path = 'docs/reporter/' + name;
    if (!existsSync(source(path))) continue;
    names.push(name);
    assert.deepEqual(files.get(name), read(path));
  }
  assert.deepEqual([...files.keys()], [...names, 'SHA256SUMS']);
  const checksums = names.map(name => createHash('sha256').update(files.get(name)).digest('hex') + '  ' + name);
  assert.equal(files.get('SHA256SUMS').toString(), checksums.join('\n') + '\n');
});
