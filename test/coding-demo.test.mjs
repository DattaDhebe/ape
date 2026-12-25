import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const context = {};
vm.runInNewContext(read('docs/workbench.js'), context);
const { codingSetupFor } = context;
const html = read('docs/index.html');
const readme = read('README.md');
const options = html.split('id="codingAgent">')[1].split('</select>')[0];
const choices = [...options.matchAll(/<option value="([^"]+)"/g)].map(m => m[1]);

test('the offline instruction checker has a dedicated link and leaves the template editor separate', () => {
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(ids.length, new Set(ids).size);
  for (const id of ['rule-check', 'ruleFindings', 'chooseRules', 'clearRules', 'ruleFiles', 'rules']) {
    assert.ok(ids.includes(id), id);
  }
  assert.ok(readme.includes('https://dattadhebe.github.io/ape/#rule-check'));
  assert.match(html, /<textarea id="rules"/);
  assert.match(html, /<input hidden id="ruleFiles" type="file" accept=".md,.txt" multiple/);
  assert.match(html, /default-src 'none'/);
});

test('every client in Get started gets a pinned preview, check and reversible installation', () => {
  const files = {
    all: 'AGENTS.md, CLAUDE.md, GEMINI.md and .github/copilot-instructions.md',
    codex: 'AGENTS.md', claude: 'CLAUDE.md', both: 'AGENTS.md and CLAUDE.md',
    gemini: 'GEMINI.md', copilot: '.github/copilot-instructions.md',
    cursor: 'AGENTS.md', windsurf: 'AGENTS.md', cline: 'AGENTS.md',
    opencode: 'AGENTS.md', agents: 'AGENTS.md',
  };
  assert.deepEqual(choices, [...Object.keys(files), 'custom']);
  const base = readme.match(/npx --ignore-scripts github:DattaDhebe\/ape#[a-f0-9]{40} setup\n/)[0].trim();
  assert.ok(readme.includes(codingSetupFor('all').message));
  for (const [name, expected] of Object.entries(files)) {
    const { command, check, previewUndo, undo, message, files: actual } = codingSetupFor(name);
    assert.equal(actual, expected);
    assert.equal(command, base + ' --agent ' + name);
    assert.equal(check, command + ' --check');
    assert.equal(undo, command + ' --undo');
    assert.equal(previewUndo, command + ' --undo --dry-run');
    assert.equal(message.split('\n')[1], command + ' --dry-run');
    const reuse = ['codex', 'claude', 'both'].includes(name);
    assert.equal(codingSetupFor(name).canInherit, reuse);
    assert.match(message, reuse ? /project folder I opened.*verified parent rule/ : /in the project root/);
    assert.match(message, /wait for my approval.*Only after I approve, replace --dry-run with --yes --verify/);
    assert.doesNotMatch(message, /--check/);
  }
  assert.throws(() => codingSetupFor('constructor'), /Unknown coding agent/);
});

test('the setup dialog offers a read-only undo preview before a confirmed restore', () => {
  const options = html.split('id="codingOperation">')[1].split('</select>')[0];
  const operations = Array.from(options.matchAll(/<option value="([^"]+)"/g), m => m[1]);
  assert.deepEqual(operations, ['command', 'check', 'previewUndo', 'undo']);
  assert.equal(codingSetupFor('custom').previewUndo, undefined);
  for (const operation of operations) {
    assert.equal(typeof codingSetupFor('both')[operation], 'string');
  }
});

test('offline setup offers each native instruction file independently, including the Copilot folder', () => {
  const paths = ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', '.github/copilot-instructions.md'];
  const targets = {
    all: paths, both: paths.slice(0, 2), claude: [paths[1]], gemini: [paths[2]], copilot: [paths[3]],
  };
  for (const agent of choices.filter(name => name !== 'custom')) {
    const { downloads } = codingSetupFor(agent);
    assert.deepEqual(Array.from(downloads, item => item.path), targets[agent] ?? ['AGENTS.md'], agent);
    for (const file of downloads) {
      assert.equal(file.name, file.path === paths[3] ? 'copilot-instructions.md' : file.path);
    }
  }
});

test('every offline file contains exactly the portable coding rule including its final newline', () => {
  const profile = read('profiles/coding.md');
  for (const agent of choices.filter(name => name !== 'custom')) {
    for (const { content } of codingSetupFor(agent).downloads) assert.equal(content, profile, agent);
  }
});

test('custom instructions carry exactly the portable rule without dependencies', () => {
  const value = codingSetupFor('custom');
  assert.deepEqual(Object.keys(value), ['message']);
  assert.equal(value.message, read('profiles/coding.md').trim());
});

test('setup links include only a supported agent identifier', () => {
  const base = 'https://dattadhebe.github.io/ape/';
  for (const id of choices) {
    assert.equal(context.demoLink('start', id), id === 'all' ? base : base + '#start/' + id);
  }
  for (const id of ['claude/notes', 'codex?key=private', 'custom#more', 'constructor', ['custom'], undefined]) {
    assert.equal(context.demoLink('start', id), base);
  }
  assert.equal(context.demoLink('editor', 'secret'), base + '#editor');
  assert.doesNotThrow(() => new vm.Script(read('docs/app.js')));
  assert.ok(html.includes('id="startAgent"'));
  assert.ok(html.includes('id="downloadPractice"'));
  assert.equal(html.match(/id="practicePrompt"[^>]*>([^<]+)/)[1],
    'Fix the Save button so a double-click sends just one request. Let me retry if saving fails.');
});
