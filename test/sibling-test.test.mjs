import assert from 'node:assert/strict';
import test from 'node:test';
import { copyFileSync, linkSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync,
  unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { nearbyTest } from '../profiles/sibling-hint.mjs';

function project(t) {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), 'ape-nearby-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 4 }));
  const cwd = join(dir, 'project');
  mkdirSync(cwd);
  const put = (name, text = 'PRIVATE DATA') => writeFileSync(join(cwd, name), text);
  const event = (name = 'ledger.ts') => ({
    cwd, hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_use_id: 'synthetic',
    tool_input: { file_path: join(cwd, name), old_string: 'before', new_string: 'after' },
    tool_response: { filePath: join(cwd, name), oldString: 'before', newString: 'after',
      userModified: false, structuredPatch: [{}] },
  });
  const observe = e => nearbyTest(e, cwd)?.hookSpecificOutput?.additionalContext ?? null;
  return { cwd, put, observe, event };
}

test('a confirmed edit suggests exactly one matching sibling convention, with no user or path text', t => {
  const { cwd, put, observe, event } = project(t);
  mkdirSync(join(cwd, '小売'));
  for (const [source, sibling, label] of [
    ['ledger.ts', 'ledger.spec.tsx', '.spec.tsx'], ['小売/価格.py', '小売/test_価格.py', 'prefix test_'],
    ['ship.py', 'ship_test.py', '_test.py'], ['marks.go', 'marks_test.go', '_test.go'],
    ['proof.rb', 'proof_spec.rb', '_spec.rb'], ['Bills.cs', 'BillsTests.cs', 'Tests.cs'],
    ['Value.java', 'ValueTest.java', 'Test.java'], ['letter.dart', 'letter_test.dart', '_test.dart'],
    ['Bill.php', 'BillTest.php', 'Test.php'], ['Parser.kt', 'ParserTest.kt', 'Test.kt'],
  ]) {
    put(source);
    const e = event(source);
    assert.equal(observe(e), null);
    put(sibling);
    const note = observe(e);
    assert.ok(note.includes(label));
    for (const privateValue of [source, sibling, cwd, 'PRIVATE DATA', 'before', 'after', 'synthetic']) {
      assert.ok(!note.includes(privateValue));
    }
    unlinkSync(join(cwd, sibling));
    assert.equal(observe(e), null);
  }
});

test('ambiguous, missing, empty, linked, unrelated and stale evidence stays silent', t => {
  const { cwd, put, observe, event } = project(t);
  put('ledger.ts');
  put('ledger.test.ts', '');
  assert.equal(observe(event()), null);
  put('ledger.test.ts');
  put('ledger.spec.ts');
  assert.equal(observe(event()), null);
  unlinkSync(join(cwd, 'ledger.spec.ts'));
  assert.ok(observe(event()));
  for (const mutate of [
    e => e.tool_name = 'Read', e => e.hook_event_name = 'UserPromptSubmit',
    e => e.tool_name = 'mcp__repo__write_file', e => e.tool_target_is_remote = true,
    e => e.error = 'failure', e => e.tool_response.isError = true, e => e.tool_use_id = '',
    e => e.tool_response.userModified = true, e => e.tool_response.structuredPatch = [],
    e => e.tool_input.new_string = 'different', e => e.tool_response.filePath += '.bak',
    e => e.cwd = join(cwd, 'subdir'), e => e.tool_response = null,
  ]) {
    const e = event();
    mutate(e);
    assert.equal(observe(e), null);
  }
  linkSync(join(cwd, 'ledger.test.ts'), join(cwd, 'alias'));
  assert.equal(observe(event()), null);
  for (const [source, sibling] of [['ledger.test.ts', 'ledger.test.spec.ts'], ['.hidden.js', '.hidden.test.js'],
    ['../outside.js', '../outside.test.js'], ['notes.md', 'notes.test.md'], ['missing.go', 'missing_test.go']]) {
    if (source !== 'missing.go') put(source);
    put(sibling);
    assert.equal(observe(event(source)), null);
  }
  const external = join(cwd, '..', 'other');
  mkdirSync(external);
  put('../other/app.js');
  put('../other/app.test.js');
  symlinkSync(external, join(cwd, 'linked'), 'junction');
  assert.equal(observe(event('linked/app.js')), null);
});

test('Claude may expand the input while keeping the relative result on Edit or Write', t => {
  const { cwd, put, event, observe } = project(t);
  mkdirSync(join(cwd, 'src'));
  put('src/unit.ts');
  put('src/unit.test.ts');
  for (const tool of ['Edit', 'Write']) {
    const e = event('src/unit.ts');
    if (tool === 'Write') {
      e.tool_name = tool;
      e.tool_input = { file_path: e.tool_input.file_path, content: 'new' };
      e.tool_response = { type: 'update', userModified: false, content: 'new', originalFile: 'old' };
    }
    for (const exact of ['src/unit.ts', './src/unit.ts']) {
      e.tool_response.filePath = exact;
      assert.ok(observe(e)?.includes('.test.ts'));
    }
    for (const bad of ['src/other.ts', 'unit.ts', '../src/unit.ts', 'src/../src/unit.ts',
      '/src/unit.ts', 'src/unit.ts\n', '', null, {}]) {
      e.tool_response.filePath = bad;
      assert.equal(observe(e), null);
    }
  }
});

test('only one successful, matching local patch or Write is eligible', t => {
  const { observe, put, event } = project(t);
  put('ledger.ts');
  put('ledger.test.ts');
  const e = event();
  const input = e.tool_input.file_path;
  e.tool_name = 'Write';
  e.tool_input = { file_path: input, content: 'new' };
  e.tool_response = { filePath: input, type: 'update', originalFile: 'old', content: 'new', userModified: false };
  assert.ok(observe(e));
  e.tool_response.originalFile = 'new';
  assert.equal(observe(e), null);
  e.tool_name = 'apply_patch';
  e.tool_input = { command: '*** Begin Patch\n*** Update File: ledger.ts\n@@\n-old\n+new\n*** End Patch' };
  const ok = 'Exit code: 0\nWall time: 0.12 seconds\nOutput:\nSuccess. Updated the following files:\nM ledger.ts\n';
  e.tool_response = ok;
  assert.ok(observe(e));
  for (const response of [ok.replace('code: 0', 'code: 1'), ok + 'M other.ts\n',
    ok.replace('ledger', 'other'), ok.replace('M ledger', 'A ledger')]) {
    assert.equal(observe({ ...e, tool_response: response }), null);
  }
  e.tool_input.command = e.tool_input.command.replace('*** End', '*** Add File: x.ts\n+x\n*** End');
  assert.equal(observe(e), null);
});

test('the standalone hook returns only a fixed JSON hint or empty output', t => {
  const { cwd, put, event } = project(t);
  const script = join(cwd, '.ape-sibling.mjs');
  copyFileSync(new URL('../profiles/sibling-hint.mjs', import.meta.url), script);
  put('ledger.ts');
  put('ledger.spec.ts');
  const run = input => {
    const r = spawnSync(process.execPath, ['--permission', '--allow-fs-read=' + cwd, script],
      { cwd, input, encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  assert.deepEqual(JSON.parse(run(JSON.stringify(event()))), { hookSpecificOutput: {
    hookEventName: 'PostToolUse',
    additionalContext: 'Nearby test candidate with suffix .spec.ts on the source stem. Respect the requested scope and project rules.',
  } });
  for (const input of ['{', '{}', JSON.stringify({ ...event(), padding: 'a'.repeat(262144) }),
    Buffer.from([0xc0, 0x80]), JSON.stringify({ ...event(), hook_event_name: 'Stop' })]) {
    assert.equal(run(input), '');
  }
});
