import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withProject } from '../../../scripts/check-setup.mjs';
import { withoutInference } from '../../../scripts/mock-turn.mjs';
import { withHomeSlot } from '../../../profiles/home.mjs';
import { replyStore } from '../../../profiles/remember.mjs';
import { codexContext } from '../../../profiles/ollama.mjs';
import { readText, sha256 } from '../../run.mjs';
import { gradeCode } from '../code-grade.mjs';
import { local } from '../collect.mjs';
import { executable } from '../runtime.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';

const file = name => new URL(name, import.meta.url);
export const source = name => readText(file(name));
const policy = 'Respect the requested format and retain all public names.';
const guides = ['AGENTS.md', 'CLAUDE.md'];
const arms = ['original', 'installed', 'stable', 'reuse'];
const clients = ['codex', 'claude'];
const workloads = ['code', 'extraction', 'classification', 'writing'];
const ledger = b => join(local, ['repeat', b.agent, b.arm, b.repeat].join('-') + '.jsonl');
const group = (a, b) => a.agent === b.agent && a.repeat === b.repeat;
const check = (condition, message) => { if (!condition) throw Error(message); };

export async function protocol() {
  const raw = await source('plan.json');
  const plan = JSON.parse(raw);
  for (const [name, hash] of Object.entries(plan.sources)) {
    assert.equal(sha256(await source(name)), hash, 'Changed protocol source ' + name);
  }
  const items = JSON.parse(await source('tasks.json'));
  assert.equal(items.length, 12);
  assert.equal(new Set(items.map(t => t.request)).size, items.length);
  for (const [i, item] of items.entries()) {
    assert.equal(item.workload, workloads[Math.floor(i / 3)]);
    assert.equal(item.id, 'repeat-' + item.workload + '-0' + (i % 3 + 1));
    assert.ok(item.request.trim() && !/[\n\r]/.test(item.request));
    if (item.workload === 'code') {
      assert.equal(item.tests.length, 8);
      for (const t of item.tests) t.preserveInput = true;
    } else if (item.workload === 'writing') assert.equal(item.rubric.length, 4);
    else assert.ok(item.expected);
  }
  const blocks = [];
  for (const repeat of [1, 2]) {
    const order = [0, 3, 6, 9, 1, 4, 7, 10, 2, 5, 8, 11];
    if (repeat === 2) order.reverse();
    // 12 distinct requests, then 8 exact repeats. Vary the repeated subset.
    const schedule = [...order, ...order.slice(0, 8)].map(i => items[i].id);
    for (const [i, agent] of (repeat === 1 ? clients : [...clients].reverse()).entries()) {
      for (const arm of (i ? [...arms].reverse() : arms)) blocks.push({ agent, arm, repeat, schedule });
    }
  }
  return { plan, digest: sha256(raw), items, blocks };
}

async function project(work) {
  return withProject(async ({ cwd, options }) => {
    const root = fileURLToPath(file('../../../entry.mjs'));
    const command = (bin, ...args) => execFileSync(bin, args, { ...options, stdio: 'pipe', encoding: 'utf8' });
    const setup = (...args) => command(process.execPath, root, 'setup', '--agent', 'both', ...args);
    const status = () => command('git', 'status', '--porcelain');
    for (const name of guides) await writeFile(join(cwd, name), policy + '\n', { flag: 'wx' });
    // A setup receipt or a guide must not introduce a variable Git status
    // reminder in the prompt. The actual guide text is checked separately.
    await writeFile(join(cwd, '.gitignore'), [...guides, '.agent-prompt-engineer.json'].join('\n') + '\n', { flag: 'wx' });
    command('git', 'add', '.gitignore');
    command('git', '-c', 'user.name=Example', '-c', 'user.email=research@example.invalid', 'commit', '-qm', 'Initial project');
    assert.equal(status(), '');
    const rule = (await source('../../../profiles/coding.md')).trim();
    let active = false;
    async function set(installed) {
      if (installed !== active) {
        if (installed) setup('--yes', '--verify');
        else setup('--undo', '--yes');
        active = installed;
      }
      if (active) setup('--check');
      else for (const name of guides) assert.equal(await readFile(join(cwd, name), 'utf8'), policy + '\n');
      assert.equal(status(), '');
    }
    await withHomeSlot(slot => work({ cwd, slot, rule, set }));
    await set(false);
  });
}

function validate(packet, agent, item, rule, installed, runtime) {
  const { original, request } = packet;
  const messages = agent === 'codex' ? original.input : original.messages;
  check(request === item.request && messages.findLast(m => m.role === 'user')?.content.at(-1)?.text === request,
    'Unexpected task in native input');
  const text = [original.system, original.instructions, ...messages.map(m => m.content)].flat()
    .map(p => typeof p === 'string' ? p : p?.text).join('\n').replaceAll('\r\n', '\n');
  for (const [needle, n] of [[policy, 1], [rule, Number(installed)], [request, 1]]) {
    check(text.split(needle).length - 1 === n, 'Unexpected project or task copies');
  }
  assert.deepEqual(packet.runtime, runtime);
  return sha256(JSON.stringify([original.tools, original.reasoning, original.thinking, original.output_config,
    original.max_tokens, original.tool_choice, original.parallel_tool_calls]));
}

function clientVersion(study, agent) {
  const v = execFileSync(executable(agent), ['--version'], { encoding: 'utf8', windowsHide: true }).trim();
  assert.equal(v, study.plan.agents[agent]);
  return v;
}

async function blockRunner(study, block, host, endpoint, preflight = false) {
  const { agent, arm, schedule } = block;
  const fixed = ['stable', 'reuse'].includes(arm);
  const version = clientVersion(study, agent);
  const { runtime } = study.plan;
  await host.set(arm !== 'original');
  assert.deepEqual(await localModel(runtime.model, endpoint), runtime);
  const path = ledger(block);
  if (!preflight) await writeFile(path, JSON.stringify({ digest: study.digest, agent, arm,
    repeat: block.repeat, version, runtime }) + '\n', { flag: 'wx', mode: 0o600 });
  let current, observed, tools, failure, seen = 0;
  const fixture = { id: 'probe', request: 'Give only the larger number of 14 and 19.' };
  const store = replyStore({ agent, cwd: host.cwd, slot: fixed ? host.slot : undefined, endpoint, version,
    observe(packet, key) {
      try {
        const hash = validate(packet, agent, current, host.rule, arm !== 'original', runtime);
        assert.equal(hash, tools ??= hash);
        check(key && !observed, 'Incomplete native identity or repeated provider attempt');
        observed = key;
      } catch (error) { failure = error; throw error; }
    } });
  try {
    for (const id of preflight ? ['probe'] : schedule) {
      current = preflight ? fixture : study.items.find(t => t.id === id);
      observed = null;
      let answer;
      try { answer = await store.ask(current.request); }
      catch (error) {
        if (failure) throw failure;
        if (!observed) throw error;
        if (preflight && !error.message.startsWith(agent + ' failed (')) throw error;
      }
      if (failure) throw failure;
      check(observed, 'Missing first request');
      if (preflight) {
        if (answer) throw Error('An answer reached the rejecting provider test');
        return { tools, key: observed };
      }
      const status = !answer ? 'unmetered' : answer.reused ? 'reused' : 'generated';
      const kept = status === 'generated' && arm === 'reuse' && answer.keep();
      const row = { id, status, usage: answer?.usage ?? null, answer: answer?.text ?? '', kept, key: observed, tools };
      await appendFile(path, JSON.stringify(row) + '\n');
      seen++;
      if (status === 'unmetered') console.log('Unmetered delivery', agent, arm, block.repeat, seen);
      if (seen % 5 === 0) console.log(agent, arm, block.repeat, seen, 'deliveries');
    }
  } finally { store.clear(); }
}

export async function readBlock(study, block) {
  const [head, ...trials] = (await readFile(ledger(block), 'utf8')).trimEnd().split('\n').map(s => JSON.parse(s));
  const { arm, agent, repeat, schedule } = block;
  assert.deepEqual(head, { digest: study.digest, agent, arm, repeat, version: study.plan.agents[agent], runtime: study.plan.runtime });
  assert.equal(trials.length, schedule.length);
  const seen = new Map();
  for (const [i, t] of trials.entries()) {
    assert.equal(t.id, schedule[i]);
    assert.match(t.key, /^[0-9a-f]{64}$/);
    assert.match(t.tools, /^[0-9a-f]{64}$/);
    assert.equal(t.tools, trials[0].tools);
    assert.ok(typeof t.answer === 'string');
    const old = seen.get(t.id);
    const hit = !!old?.kept && old.key === t.key;
    assert.equal(t.status === 'reused', hit);
    if (hit) check(t.answer === old.answer, 'Reused text changed');
    if (t.status === 'unmetered') check(t.answer === '', 'Unexpected unmetered reply');
    if (t.kept) assert.ok(arm === 'reuse' && t.status === 'generated');
    seen.set(t.id, t);
  }
  return { trials };
}

export async function matched(study, selected = study.blocks) {
  const runs = await Promise.all(selected.map(b => readBlock(study, b)));
  for (const [i, b] of selected.entries()) {
    const ref = runs[selected.findIndex(a => group(a, b) && a.arm === 'stable')];
    for (const [j, trial] of runs[i].trials.entries()) {
      assert.equal(trial.tools, ref.trials[j].tools);
      if (b.arm === 'reuse') check(trial.key === ref.trials[j].key, 'Different native request in matched stable blocks');
    }
  }
  return runs.map(run => ({ trials: run.trials.map(({ tools, key, ...safe }) => safe) }));
}

export async function trialProbe(study) {
  for (const agent of clients) await project(async host => withoutInference(study.plan.runtime, async endpoint => {
    const blocks = study.blocks.filter(b => b.agent === agent && b.repeat === 1);
    const results = {};
    for (const b of blocks) results[b.arm] = await blockRunner(study, b, host, endpoint, true);
    assert.equal(new Set(Object.values(results).map(r => r.tools)).size, 1);
    check(results.stable.key === results.reuse.key, 'Unstable native input');
    console.log(agent, 'four setup checks passed');
  }));
}

async function collect(study) {
  await mkdir(local, { recursive: true });
  let first = 0;
  for (const [i, b] of study.blocks.entries()) {
    try { await readFile(ledger(b)); }
    catch (e) { if (e.code === 'ENOENT') continue; throw e; }
    assert.equal(i, first, 'Gap in recorded blocks');
    await readBlock(study, b);
    first++;
  }
  assert.equal(first % 4, 0, 'Only resume after four complete paired blocks');
  if (first) await matched(study, study.blocks.slice(0, first));
  for (let i = first; i < study.blocks.length; i += 4) {
    const blocks = study.blocks.slice(i, i + 4);
    await project(async host => {
      for (const b of blocks) await withLocalServer(async endpoint => {
        await waitForCold(endpoint);
        await blockRunner(study, b, host, endpoint);
      }, { context: codexContext, warm: true });
    });
    await matched(study, blocks);
    console.log('Four blocks verified', blocks[0].agent, blocks[0].repeat);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const action = process.argv[2];
  const study = await protocol();
  if (action === 'audit') {
    for (const t of study.items.filter(t => t.workload === 'code')) assert.ok(await gradeCode(t.reference, t.tests));
    console.log(study.digest, study.blocks.length, 'blocks,', study.blocks.length * 20, 'deliveries, references passed');
  } else if (['mock', 'collect'].includes(action)) {
    assert.equal(process.version, study.plan.node);
    await trialProbe(study);
    if (action === 'collect') await collect(study);
  } else throw Error('Use audit, mock or collect');
}
