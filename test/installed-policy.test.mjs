import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { automaticPolicy, deliver } from '../ask.mjs';

const cli = fileURLToPath(new URL('../ape.mjs', import.meta.url));
const request = 'A shop sold 8 pears. Return only a JSON object with keys item and count. Use the plural item name and a numeric count.';
const answer = '```json\n{"item":"pears","count":8}\n```';
async function project(t) {
  const cwd = await mkdtemp(join(tmpdir(), 'ape-qualify-'));
  t.after(() => rm(cwd, { recursive: true, force: true, maxRetries: 10 }));
  const setup = (...args) => execFileSync(process.execPath, [cli, 'setup', ...args, '--yes'],
    { cwd, windowsHide: true, stdio: 'pipe' });
  const turn = { agent: 'claude', cwd, request, version: '2.1.351 (Claude Code)', cold: true };
  return { cwd, setup, turn };
}

test('coding delivery requires a verified cold Claude turn with unchanged request, runtime and usage', async t => {
  const { setup, turn } = await project(t);
  setup('--agent', 'all');
  const policy = await automaticPolicy(turn);
  assert.equal(policy?.profile, 'coding');
  for (const change of [
    { agent: 'codex', version: 'codex-cli 0.177.4' }, { version: '2.1.352 (Claude Code)' },
    { cold: false }, { cold: undefined }, { request: 'Fix the API so its response is only a JSON object.' },
    { request: 'Return a JSON object in a Markdown block.' }, { request: 'Summarize this.' },
  ]) assert.equal(await automaticPolicy({ ...turn, ...change }), null);

  const result = { answer, input: 1700, output: 26, cacheRead: 0, cacheWrite: 0, extraCost: 0,
    runtime: policy.runtime, call: { guide: policy.guide, tools: policy.toolsHash, topic: null } };
  const models = [{ digest: policy.runtime.digest, context_length: 12288 }];
  const skip = { eligible: false, text: answer };
  assert.deepEqual(deliver(policy, request, result, models), { eligible: true, text: '{"item":"pears","count":8}' });
  assert.deepEqual(deliver(policy, request + ' Please.', result, models), skip);
  for (const change of [
    { cacheRead: 1 }, { extraCost: 1 }, { input: 0 }, { runtime: { ...policy.runtime, ollama: 'unknown' } },
    ...[{ tools: '' }, { guide: '' }, { developerParts: 1 }, { topic: 'code' }].map(call => ({ call: { ...result.call, ...call } })),
  ]) assert.deepEqual(deliver(policy, request, { ...result, ...change }, models), skip);
  for (const state of [null, [], [...models, ...models], [{ ...models[0], digest: 'other' }],
    [{ ...models[0], context_length: 8192 }]]) assert.deepEqual(deliver(policy, request, result, state), skip);
  const duplicate = '```json\n{"count":1,"count":8}\n```';
  assert.equal(deliver(policy, request, { ...result, answer: duplicate }, models).text, duplicate);
});

test('recheck the complete setup receipt, direct guides and competing rules every turn, including undo', async t => {
  const { cwd, setup, turn } = await project(t);
  assert.equal(await automaticPolicy(turn), null);
  setup('--agent', 'claude');
  assert.equal(await automaticPolicy(turn), null);
  setup('--undo');
  setup('--agent', 'all');
  for (const name of ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', '.github/copilot-instructions.md', '.agent-prompt-engineer.json']) {
    const path = join(cwd, name);
    const contents = await readFile(path, 'utf8');
    await rm(path);
    assert.equal(await automaticPolicy(turn), null);
    if (name.endsWith('.json')) {
      for (const change of [
        r => { r.files['CLAUDE.md'].bytes = 0; }, r => { delete r.madeGithub; },
        r => { delete r.files['GEMINI.md']; }, r => { r.files.unknown = {}; },
      ]) {
        const receipt = JSON.parse(contents);
        change(receipt);
        await writeFile(path, JSON.stringify(receipt, null, 2) + '\n');
        assert.equal(await automaticPolicy(turn), null);
      }
      await writeFile(path, contents.trim());
    } else {
      await writeFile(path, contents + 'Extra project rules.\n');
    }
    assert.equal(await automaticPolicy(turn), null);
    await writeFile(path, contents);
  }
  for (const name of ['.claude', '.mcp.json', 'CLAUDE.local.md', 'AGENTS.override.md']) {
    const path = join(cwd, name);
    if (name === '.claude') await mkdir(path);
    else await writeFile(path, '{}');
    assert.equal(await automaticPolicy(turn), null);
    await rm(path, { recursive: true });
  }
  assert.equal((await automaticPolicy(turn))?.profile, 'coding');
  setup('--undo');
  assert.equal(await automaticPolicy(turn), null);
});
