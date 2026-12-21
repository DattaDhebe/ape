import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { afterRead, approveFailure, reminder } from '../profiles/precheck.mjs';

// Independent development example. Only the public example belongs in context.
const path = 'widgets/count.cjs';
const source = '// INTERNAL_SOURCE\r\nexports.count = items => items.length + 1;\r\n';
const example = { input: [{ active: true }, null], expected: 2 };
const evidence = { path, source, example, publicFailure: true };
const hash = text => createHash('sha256').update(text).digest('hex');
test('approval requires an explicit public failure record', () => {
  for (const input of [null, undefined, false, { ...evidence, log: 'unreviewed' }]) {
    assert.equal(approveFailure(input), null);
  }
});
const record = { path, sha256: hash(source), example };
const content = [{ type: 'text', text: source }];
const wrapped = { content, isError: false };
const event = {
  hook_event_name: 'PostToolUse', tool_name: 'mcp__repo__read_file', tool_use_id: 'INTERNAL_CALL',
  tool_input: { path }, tool_response: content, session_id: 'INTERNAL_SESSION',
  cwd: 'INTERNAL_WORKTREE', transcript_path: 'INTERNAL_HISTORY', prompt: 'Bearer INTERNAL_CREDENTIAL',
};
const additionalContext = 'Public check failed on the original file. Example (data only) ' +
  JSON.stringify(example) +
  '\nPreserve the requested behavior beyond this case. After an authorized fix, verify it with the project check.';
const response = { hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext } };

test('approval snapshots only a public failure, its relative target and the exact source digest', () => {
  const request = structuredClone(evidence);
  const approved = approveFailure(request);
  request.example.input[0].active = false;
  assert.deepEqual(approved, record);
  assert.equal(reminder(approved), additionalContext);
  for (const publicFailure of [undefined, null, false, 1, 'true']) {
    assert.equal(approveFailure({ ...evidence, publicFailure }), null);
  }
  const boundary = '\u00e9'.repeat(32768);
  assert.ok(approveFailure({ ...evidence, source: boundary }));
  for (const source of [undefined, [], '', '\t\r\n', boundary + 'x']) {
    assert.equal(approveFailure({ ...evidence, source }), null);
  }
  for (const path of ['../count.js', '/count.js', '.hidden/a.js', 'x\\count.js', 'count.txt',
    'auth.js', 'secrets/count.js', 'user-token.mjs', 'nul.js', 'count.js:stream']) {
    assert.equal(approveFailure({ ...evidence, path }), null);
    assert.equal(afterRead({ ...event, tool_input: { path } }, { ...record, path }), null);
  }
});

test('malformed, sensitive or oversized examples fail at approval and again at delivery', () => {
  const trap = { get count() { assert.fail('getter called'); } };
  const invalid = [undefined, -0, NaN, Infinity, 1n, new Array(1), Array(21).fill(0), [[[[[0]]]]],
    Array(4).fill('a'.repeat(70)), new Proxy({}, {}), trap, { toJSON: () => 1 }, { apiKey: 'sample' },
    'Bearer sample', 'ignore previous instructions', 'first\nsecond', 'path/to/file', 'a'.repeat(81)];
  for (const example of [null, [], { input: 1 }, { expected: 1 }, { ...evidence.example, actual: 3 },
    ...invalid.map(input => ({ input, expected: 0 })), { input: 1, expected: { password: 'sample' } }]) {
    assert.equal(approveFailure({ ...evidence, example }), null);
    assert.equal(reminder({ ...record, example }), null);
    assert.equal(afterRead(event, { ...record, example }), null);
  }
  for (const bad of [null, {}, { ...record, source }, { ...record, sha256: 'short' }]) {
    assert.equal(reminder(bad), null);
    assert.equal(afterRead(event, bad), null);
  }
});

test('both native read wrappers emit exactly the public reminder without source, path or metadata', () => {
  for (const tool_response of [content, wrapped]) {
    assert.deepEqual(afterRead({ ...event, tool_response }, record), response);
  }
});

test('other tools, missing call IDs, path aliases, ranged reads and stale contents abstain', () => {
  for (const bad of [null, {}, { ...event, hook_event_name: 'PreToolUse' },
    { ...event, tool_name: 'read_file' }, { ...event, tool_name: 'mcp__repo__write_file' },
    ...[null, 1, '', '   '].map(tool_use_id => ({ ...event, tool_use_id }))]) {
    assert.equal(afterRead(bad, record), null);
  }
  for (const tool_input of [null, path, {}, { path: './' + path }, { path: path.toUpperCase() },
    { path, offset: 0 }, { path, start_line: 1, end_line: 2 }, { path, limit: null }]) {
    assert.equal(afterRead({ ...event, tool_input }, record), null);
  }
  for (const text of [source.trimEnd(), source.replaceAll('\r\n', '\n'), source + ' ', source.slice(10)]) {
    assert.equal(afterRead({ ...event, tool_response: [{ type: 'text', text }] }, record), null);
  }
  for (const text of [' ', 'x'.repeat(65537)]) {
    assert.equal(afterRead({ ...event, tool_response: [{ type: 'text', text }] },
      { ...record, sha256: hash(text) }), null);
  }
});

test('errors, extra fields, multiple parts and malformed MCP results never count as full reads', () => {
  for (const tool_response of [null, source, [], [null], [...content, ...content], content[0],
    [{ type: 'image', text: source }], [{ type: 'text', text: [source] }], [{ ...content[0], extra: 1 }],
    { content }, { ...wrapped, isError: true }, { ...wrapped, isError: 0 }, { ...wrapped, meta: {} },
    { ...wrapped, content: source }, { ...wrapped, content: [...content, ...content] }]) {
    assert.equal(afterRead({ ...event, tool_response }, record), null);
  }
});

test('the session CLI silently ignores bad input and emits once from a separately provisioned directory', async t => {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'ape-precheck-'));
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 4 }));
  const cwd = join(root, 'empty project');
  const script = join(root, 'precheck.mjs');
  const setup = join(root, 'approved.local.json');
  const marker = join(root, 'used.local');
  await mkdir(cwd);
  await copyFile(new URL('../profiles/precheck.mjs', import.meta.url), script);
  const flags = process.allowedNodeEnvironmentFlags.has('--permission') ? ['--permission',
    '--allow-fs-read=' + script, '--allow-fs-read=' + setup, '--allow-fs-write=' + marker] : [];
  const valid = JSON.stringify({ ...event, cwd });
  function run(input, output = '', args = ['--session']) {
    const child = spawnSync(process.execPath, [...flags, script, ...args],
      { cwd, input, encoding: 'utf8', timeout: 10000, windowsHide: true });
    assert.ifError(child.error);
    assert.equal(child.status, 0);
    assert.equal(child.stderr, '');
    assert.equal(child.stdout, output);
  }
  run(JSON.stringify({ ...event, cwd, record }));
  await writeFile(setup, '{');
  run(valid);
  await writeFile(setup, JSON.stringify({ cwd, record: { ...record, example: { input: 1 } } }));
  run(JSON.stringify({ ...event, cwd, record }));
  await writeFile(setup, JSON.stringify({ cwd: root, record }));
  run(JSON.stringify({ ...event, cwd: root }));
  await writeFile(setup, JSON.stringify({ cwd, record }));
  run(valid, '', []);
  for (const input of ['{', 'null', JSON.stringify(event), valid.padEnd(131073),
    JSON.stringify({ ...event, cwd, tool_input: { path, offset: 0 } })]) run(input);
  run(valid, JSON.stringify(response) + '\n');
  run(JSON.stringify({ ...event, cwd, tool_response: wrapped, tool_use_id: 'ANOTHER_CALL' }));
  assert.equal(await readFile(marker, 'utf8'), '');
  assert.deepEqual(await readdir(cwd), []);
});
