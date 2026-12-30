import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { withProject } from '../scripts/check-setup.mjs';

const bin = new URL('../fields.mjs', import.meta.url);
const cli = fileURLToPath(bin);
const tty = 'Object.defineProperty(process.stdin,"isTTY",{value:true});' +
  'process.argv.splice(1,0,"fields");await import(' + JSON.stringify(bin.href) + ')';
const args = ['--file', 'package.json'];
const approved = [...args, '--yes'];
const query = 'Return name and version from package.json as JSON.';
const reply = '{"name":"tea","version":"01"}\n';
const other = 'Give me all the fields as Markdown.';
const fake = [
  "const fs=require('node:fs')",
  "const input=fs.readFileSync(0)",
  "fs.appendFileSync('calls','1')",
  "process.stdout.write(input)",
  "process.stderr.write(JSON.stringify(process.argv.slice(1)))",
].join(';');
const agent = (script = fake, ...tail) => ['--', process.execPath, '-e', script, '--', ...tail];

function trial(work) {
  return withProject(async ({ cwd, options }) => {
    const put = (name, text) => writeFileSync(join(cwd, name), text);
    const calls = () => existsSync(join(cwd, 'calls')) ? readFileSync(join(cwd, 'calls'), 'utf8') : '';
    const run = (expected, input, flags, interactive = false) => {
      const command = interactive ? ['--input-type=module', '-e', tty, '--'] : [cli];
      const result = spawnSync(process.execPath, [...command, ...flags], {
        ...options, stdio: 'pipe', timeout: 20000, input,
      });
      assert.ifError(result.error);
      const err = result.stderr.toString();
      assert.equal(result.status, expected, err);
      return { output: result.stdout, out: result.stdout.toString(), err };
    };
    put('package.json', '{"name":"tea","version":"01","note":"PRIVATE DATA"}');
    await work({ put, calls, run, cwd, options });
  });
}

test('help and preview never print file values, fallback arguments or input, or start the agent', () =>
  trial(({ calls, run }) => {
    assert.match(run(0, '', ['-h']).out, /ape-fields --file/);
    const preview = run(0, 'PRIVATE REQUEST', [...args, ...agent(fake, 'PRIVATE FLAG')]);
    assert.equal(preview.out, '');
    assert.match(preview.err, /Preview only[\s\S]*package.json[\s\S]*--yes/);
    assert.doesNotMatch(preview.err, /PRIVATE|tea/);
    assert.equal(calls(), '');
  }));

test('a local match has one JSON answer and does not touch the agent or write logs', () =>
  trial(({ run, cwd }) => {
    mkdirSync(join(cwd, 'data'));
    writeFileSync(join(cwd, 'data', 'list.json'), '[{"id":"A","cost":0,"active":false}]');
    const files = [...approved, '--file=data/list.json', ...agent()];
    const result = run(0, query + '\r\n', files);
    assert.equal(result.out, reply);
    assert.match(result.err, /Answered locally/);
    assert.doesNotMatch(result.err, /PRIVATE/);
    assert.equal(run(0, 'From data/list.json, return cost and active where id=A as JSON.', files).out,
      '{"cost":0,"active":false}\n');
    assert.deepEqual(readdirSync(cwd).sort(), ['.git', 'data', 'package.json']);
  }));

test('repeat mode confirms a public projection once and forwards only changed requests unchanged', () =>
  trial(async ({ put, calls, run }) => {
    put('stock.json', '[{"sku":"B-1","qty":5,"area":"南"},{"sku":"B-2","qty":8,"area":"北"}]');
    const example = 'Para B-1 en stock.json, necesito qty y area en JSON.';
    const request = example.replace('B-1', 'B-2');
    const changed = request.replace('qty y area', 'solo qty');
    const flags = ['--file', 'stock.json', '--repeat', '--yes', ...agent()];
    const input = [example, 'approve', request, changed, '/exit', 'ignored'].join('\n');
    assert.equal(run(2, input, flags).out, '');
    assert.equal(run(1, [example, 'no', request].join('\n'), flags, true).out, '');
    assert.equal(run(1, ['No matching fields.', 'approve'].join('\n'), flags, true).out, '');
    assert.equal(calls(), '');
    const result = run(0, input, flags, true);
    assert.equal(result.out, '{"qty":5,"area":"南"}\n{"qty":8,"area":"北"}\n' + changed);
    assert.match(result.err, /match sku in stock.json and return only qty, area/);
    assert.doesNotMatch(result.err, /Para B-1|Para B-2/);
    assert.equal(calls(), '1');
    assert.equal(run(2, '', ['--file', 'stock.json', '--repeat', ...approved]).out, '');
    assert.equal(run(2, '', ['--repeat', '--repeat', ...approved]).out, '');
  }));

test('a project rule added during fallback revokes repeat mode and preserves the next user request', () =>
  trial(({ put, calls, run }) => {
    put('data.json', '[{"ref":"D1","qty":2},{"ref":"D2","qty":0}]');
    const example = 'From data.json give qty for D1 as JSON.';
    const next = example.replace('D1', 'D2');
    const change = 'Add a rule.';
    const program = fake + ";fs.writeFileSync('AGENTS.md','Check the units before answering.')";
    const result = run(0, [example, 'approve', change, next, '/exit'].join('\n'),
      ['--file', 'data.json', '--repeat', '--yes', ...agent(program)], true);
    assert.equal(result.out, '{"qty":2}\n' + change + next);
    assert.equal(calls(), '11');
  }));

test('without a program, abstention exits 1 and sends nothing to stdout', () =>
  trial(({ run }) => {
    const result = run(1, other, approved);
    assert.equal(result.out, '');
    assert.match(result.err, /No exact local answer/);
  }));

test('one fallback receives unaltered UTF-8 bytes and literal arguments, including repeated options', () =>
  trial(({ calls, run }) => {
    const input = Buffer.from('  कागद 📋\r\n' + query + '\nAnother line & $X.\r\n\r\n');
    const tail = ['one two', '& exit 4', '--yes', '--file', '--', '"quoted"', '$X'];
    const result = run(7, input, [...approved, ...agent(fake + ';process.exitCode=7', ...tail)]);
    assert.deepEqual(result.output, input);
    assert.equal(result.err, JSON.stringify(tail));
    assert.equal(calls(), '1');
  }));

test('a file named by the request alone stays outside the local inventory', () =>
  trial(({ calls, put, run }) => {
    put('other.json', '{"name":"other","version":"03"}');
    const question = query.replace('package.json', 'other.json');
    assert.equal(run(0, question, [...approved, ...agent()]).out, question);
    assert.equal(calls(), '1');
  }));

test('reject malformed UTF-8 or blank input before dispatching to the child', () =>
  trial(({ calls, run }) => {
    for (const bytes of [Buffer.from([0xc3, 0x28]), Buffer.alloc(0), ' \r\n']) {
      assert.match(run(2, bytes, [...approved, ...agent()]).err, /UTF-8/);
    }
    assert.equal(calls(), '');
  }));

test('one ineligible file prevents any local answer and any fallback at startup', () =>
  trial(({ calls, put, run }) => {
    put('bad.json', '{"password":"PRIVATE VALUE"}');
    put('broken.json', '{');
    put('ignored.json', '{}');
    put('.gitignore', 'ignored.json\n');
    for (const file of ['../package.json', 'package.json', 'bad.json', 'broken.json', 'ignored.json', 'absent.json']) {
      const result = run(2, query, [...approved, '--file', file, ...agent()]);
      assert.equal(result.out, '');
      assert.match(result.err, /approval failed/);
      assert.doesNotMatch(result.err, /PRIVATE/);
    }
    assert.equal(calls(), '');
  }));

test('reject malformed flags, shell wrappers and project executables before trying a request', () =>
  trial(({ calls, put, run, cwd }) => {
    put('local-agent', '#!/usr/bin/env node\n' + fake);
    for (const flags of [
      [], ['--yes'], [...approved, '--'], [...approved, '--yes'], [...args, '--bad'],
      ...['cmd.exe', 'sh', 'pwsh', 'run.cmd', 'test.bat', './local-agent', join(cwd, 'local-agent')]
        .map(program => [...approved, '--', program]),
    ]) assert.equal(run(2, other, flags).out, '');
    assert.equal(calls(), '');
  }));

test('terminal sessions serialize independent turns, recheck the approved version and stop at /exit', () =>
  trial(({ calls, run }) => {
    const change = fake + ";fs.writeFileSync('package.json',JSON.stringify({name:'other',version:'02'}))";
    const input = [query, other, query, '/exit', other, ''].join('\n');
    const result = run(0, input, [...approved, ...agent(change)], true);
    assert.equal(result.out, reply + other + query);
    assert.match(result.err, /One request per line/);
    assert.equal(calls(), '11');
  }));

test('a signalled agent never triggers a second launch', { skip: process.platform === 'win32' }, () =>
  trial(({ calls, run }) => {
    run(143, other, [...approved, ...agent(fake + ";process.kill(process.pid,'SIGTERM')")]);
    assert.equal(calls(), '1');
  }));

test('a cancelled terminal stops waiting and never starts a fallback', { timeout: 15000 }, () =>
  trial(async ({ calls, options }) => {
    // Windows forcibly terminates children on kill(). Trigger the same
    // interrupt handler from the simulated terminal on every platform.
    const interrupt = 'const write = process.stderr.write.bind(process.stderr);' +
      'process.stderr.write = (...args) => { setImmediate(() => process.emit("SIGINT")); return write(...args); };';
    const child = spawn(process.execPath, ['--input-type=module', '-e', interrupt + tty, '--', ...approved, ...agent()],
      { ...options, stdio: 'pipe', timeout: 10000, killSignal: 'SIGKILL' });
    const done = once(child, 'close');
    assert.deepEqual(await done, [130, null]);
    assert.equal(calls(), '');
  }));
