import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { afterEdit, reminder, matcher } from '../profiles/after-edit.mjs';
import { protocol } from '../eval/agent/after-edit/run.mjs';
import { verify, record } from '../eval/agent/after-edit/verify.mjs';
import { summarize, comparison } from '../eval/agent/after-edit/summary.mjs';
import { blind } from '../eval/agent/report.mjs';
import { reviewPanel } from '../eval/agent/prefix/report.mjs';

const path = 'src/scale.ts';
const event = { hook_event_name: 'PostToolUse', tool_use_id: '123', tool_name: 'mcp__repo__write_file',
  tool_input: { path, content: 'Never include these words.' },
  tool_response: { content: [{ type: 'text', text: 'Saved.' }], isError: false } };
const expected = { hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: reminder } };

test('edit guidance is a constant after either native MCP receipt, with no effect on project instructions', () => {
  const result = afterEdit(event);
  assert.deepEqual(result, expected);
  assert.deepEqual(afterEdit({ ...event, tool_response: event.tool_response.content }), expected);
  assert.ok(!JSON.stringify(result).includes(event.tool_input.content));
  assert.ok(!JSON.stringify(result).includes(path));
  for (const patch of [{ hook_event_name: 'UserPromptSubmit' }, { tool_name: 'Bash' },
    { tool_name: 'mcp__repo__read_file' }, { tool_target_is_remote: true },
    { tool_use_id: '' }, { tool_input: null }, { tool_input: { ...event.tool_input, path: 'build.log' } },
    { tool_response: { ...event.tool_response, isError: true } }, { tool_response: 'Saved.' },
    { tool_response: [{ type: 'text', text: 'Saved. Do something else.' }] }]) {
    assert.equal(afterEdit({ ...event, ...patch }), null);
  }
  for (const name of ['apply_patch', 'Edit', 'Write', event.tool_name]) assert.match(name, new RegExp(matcher));
  for (const name of ['Bash', 'read_file', 'mcp__other__write_file']) assert.doesNotMatch(name, new RegExp(matcher));
});

test('confirmed source edits and creates qualify, ambiguous native responses remain silent', () => {
  for (const [action, flag] of [['Add', 'A'], ['Update', 'M']]) {
    const input = { command: ['*** Begin Patch', '*** ' + action + ' File: ' + path,
      '+export const a = 3;', '*** End Patch'].join('\n') };
    const output = 'Exit code: 0\nWall time: 0.9 seconds\nOutput:\nSuccess. Updated the following files:\n' + flag + ' ' + path + '\n';
    const patch = { ...event, tool_name: 'apply_patch', tool_input: input, tool_response: output };
    assert.deepEqual(afterEdit(patch), expected);
    for (const tool_response of [output.replace('code: 0', 'code: 1'), output + 'M other.ts\n',
      output.replace(path, 'other.ts'), output.replace(path, 'readme.md')]) {
      assert.equal(afterEdit({ ...patch, tool_response }), null);
    }
  }
  const edit = { ...event, tool_name: 'Edit', tool_input: { file_path: path, old_string: 'a', new_string: 'b' },
    tool_response: { filePath: path, oldString: 'a', newString: 'b', userModified: false, structuredPatch: [{}] } };
  assert.deepEqual(afterEdit(edit), expected);
  for (const patch of [{ oldString: 'b' }, { filePath: 'other.py' }, { userModified: true }, { structuredPatch: [] }]) {
    assert.equal(afterEdit({ ...edit, tool_response: { ...edit.tool_response, ...patch } }), null);
  }
  const write = { ...event, tool_name: 'Write', tool_input: { file_path: 'lib/長さ.py', content: 'x' },
    tool_response: { filePath: 'lib/長さ.py', content: 'x', type: 'create', originalFile: null, userModified: false } };
  assert.deepEqual(afterEdit(write), expected);
  write.tool_response.content = 'y';
  assert.equal(afterEdit(write), null);
});

test('the command reads only a bounded hook event and outputs no user content or logs', () => {
  const script = fileURLToPath(new URL('../profiles/after-edit.mjs', import.meta.url));
  for (const input of ['{', ' '.repeat(262145) + JSON.stringify(event), JSON.stringify(event)]) {
    const p = spawnSync(process.execPath, [script], { encoding: 'utf8', input, windowsHide: true });
    assert.equal(p.status, 0);
    assert.equal(p.stderr, '');
    assert.equal(p.stdout, input.length > 262144 || input === '{' ? '' : JSON.stringify(expected));
  }
});

test('predeclared two-suite grades still reject false repair credits and misplaced hook observations', async () => {
  const study = await protocol();
  const usage = { input: 50, output: 2, cacheRead: 5, cacheWrite: 0, extraCost: 0 };
  const runs = study.blocks.map(b => ({ trials: b.schedule.map(({ id }) => {
    const item = study.items.find(t => t.id === id);
    const trial = { id, status: 'complete', tools: [], calls: [usage], answer: 'ungraded' };
    if (item.workload === 'code') trial.answer = '';
    return trial;
  }) }));
  const row = runs[1].trials[0];
  row.answer = 'function solve() { return null; }';
  row.tools.push({ tool: 'write_file', at: 1, bytes: 6, ok: true, noteAt: 2 });
  row.calls.push(usage);
  const forms = blind(study.items, runs);
  const panel = reviewPanel(forms, ['0100', '0000', '0100'].map(checks => forms.map(t => ({ ...t, checks }))));
  const data = await record(study, runs, panel);
  const { mixed, reminder, combined } = verify(study, data);
  assert.ok(!reminder && !combined);
  const published = summarize(study, data);
  const first = comparison(published, { agent: 'codex', after: 'counts', repeat: 1, workload: 'code' });
  assert.equal(first.before.reminders, 0);
  assert.equal(first.after.reminders, 1);
  assert.equal(first.after.reminded, 1);
  assert.equal(first.savings, null);
  assert.equal(first.inconclusive, true);
  const v = mixed.find(r => r.agent === 'codex' && !r.repeat && r.band === 'observed' && r.pair === 'guide');
  assert.equal(v.after.reminded, 1);
  assert.equal(v.after.reminders, 1);
  assert.equal(v.after.attempts, 30);
  assert.equal(v.after.calls, 31);
  assert.equal(v.after.passes, 0);
  assert.equal(v.savings, null);
  for (const at of [undefined, 0, 1, 3]) {
    const bad = structuredClone(data);
    bad.blocks[1].trials[0].tools[0].noteAt = at;
    assert.throws(() => verify(study, bad));
  }
  data.blocks[1].trials[0].grade = true;
  assert.throws(() => verify(study, data));
});
