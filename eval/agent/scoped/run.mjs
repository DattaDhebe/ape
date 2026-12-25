// Inspect native client requests in memory. Keep numbers only. The local
// endpoint rejects every call, so no model or tools can run in this study.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readText, sha256 } from '../../run.mjs';
import { executable } from '../runtime.mjs';
import { session, verifyActivation, withProject } from '../../../scripts/check-setup.mjs';
import { folderGuide } from '../../../profiles/folder-guide.mjs';

const here = path => new URL(path, import.meta.url);
const plan = JSON.parse(await readText(here('plan.json')));
const cases = JSON.parse(await readText(here('requests.json')));
const source = await readText(here('handbook.md'));
const rule = (await readText(here('../../../profiles/coding.md'))).trim();
const files = { codex: 'AGENTS.md', claude: 'CLAUDE.md' };
const guides = Object.fromEntries(Object.entries(files).map(([agent, file]) =>
  [agent, folderGuide(source, file, rule)]));
const agents = Object.keys(files);
const trials = [1, 2];
const arms = ['original', 'scoped'];
const count = bytes => Buffer.byteLength(bytes);
const policy = source.split('\n\n')[0];

async function freeze() {
  for (const [path, expected] of Object.entries(plan.inputs)) {
    assert.equal(sha256(await readText(here(path))), expected, 'Frozen input changed in ' + path);
  }
  assert.equal(new Set(cases.map(c => c.id)).size, 18);
  assert.equal(cases.length * agents.length * arms.length * trials.length, plan.sessions);
  for (const c of cases) {
    assert.ok(!c.cwd || guides.codex.sections.some(s => s.path === c.cwd));
    assert.ok(!c.request.includes(rule) && c.request.trim() === c.request);
  }
}

function expected(agent, c, arm) {
  const guide = guides[agent];
  const scoped = arm === 'scoped';
  const loaded = guide.sections.filter(s => !scoped || s.path === c.cwd);
  return { guideBytes: scoped ? guide.bytes + (loaded.length ? count(loaded[0].text) : 0) : count(source),
    references: loaded.length };
}

function inspect(packet, agent, c, arm, codec, inventories) {
  const scoped = arm === 'scoped';
  const guide = guides[agent];
  const copies = verifyActivation(packet, agent, c.request, rule, Number(scoped));
  assert.equal(copies(policy), 1, 'Shared policy changed.');
  assert.equal(copies((scoped ? guide.root : source).trimEnd()), 1, 'Incomplete root guide.');
  for (const { path, text } of guide.sections) {
    const needed = Number(!scoped || c.cwd === path);
    assert.equal(copies(text.trimEnd()), needed, 'Unexpected reference.');
    for (const p of text.trim().split('\n\n').slice(1, -1)) {
      assert.equal(copies(p), needed, 'Missing or repeated reference paragraph.');
    }
    const index = 'Optional reference in ' + path + '/' + files[agent] + ' from the Git root.';
    assert.equal(copies(index), Number(scoped), 'Missing or repeated lookup.');
  }
  const names = packet.tools.map(t => t.name);
  inventories[agent] ??= names;
  assert.deepEqual(names, inventories[agent]);
  const messages = agent === 'codex' ? packet.input : packet.messages;
  assert.ok(agent === 'codex' ? messages.some(m => m.role === 'developer') : packet.system?.length);
  const text = [packet.system, packet.instructions, ...messages.map(m => m.content)].flat()
    .map(part => typeof part === 'string' ? part : part?.text).filter(t => typeof t === 'string')
    .join('\n').replaceAll('\r\n', '\n').trimEnd();
  const tools = JSON.stringify(packet.tools);
  const tokens = s => codec.encode(s, [], []).length;
  return { ...expected(agent, c, arm), textBytes: count(text), toolBytes: count(tools),
    textTokens: tokens(text), toolTokens: tokens(tools) };
}

async function collect() {
  await freeze();
  const require = createRequire(import.meta.url);
  assert.equal(require(join(require.resolve('js-tiktoken'), '../../package.json')).version, plan.tokenizer.version);
  const codec = require('js-tiktoken').getEncoding(plan.tokenizer.encoding);
  for (const agent of agents) {
    const run = spawnSync(executable(agent), ['--version'], { encoding: 'utf8', windowsHide: true, timeout: 15000 });
    assert.equal(run.status, 0);
    assert.equal(run.stdout.trim(), plan.clients[agent]);
  }
  const rows = [], inventories = {};
  await withProject(async ({ cwd, root, options }) => {
    function run(command, args) {
      const r = spawnSync(command, args, { ...options, stdio: 'pipe', encoding: 'utf8' });
      assert.equal(r.status, 0, 'Disposable project command failed.');
      return r.stdout.trim();
    }
    const git = (...args) => run('git', args);
    const scope = (...args) => run(process.execPath,
      [fileURLToPath(here('../../../cli.mjs')), 'scope', '--agent', 'both', ...args]);
    for (const s of guides.codex.sections) await mkdir(join(cwd, s.path), { recursive: true });
    for (const file of Object.values(files)) await writeFile(join(cwd, file), source, { flag: 'wx' });
    const commit = () => {
      git('add', '-A');
      git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'Guide layout');
      assert.equal(git('status', '--porcelain'), '');
    };
    commit();
    let current = 'original';
    for (const trial of trials) {
      const order = trial === 1 ? arms : arms.toReversed();
      for (const arm of order) {
        if (arm !== current) {
          if (arm === 'scoped') scope('--yes');
          else scope('--undo', '--yes');
          commit();
          current = arm;
        }
        if (arm === 'scoped') scope('--check');
        else for (const file of Object.values(files)) assert.equal(await readFile(join(cwd, file), 'utf8'), source);
        for (const c of trial === 1 ? cases : cases.toReversed()) {
          // Wait for both clients before changing or disposing of the project.
          const pair = await Promise.allSettled(agents.map(async agent => {
            const home = join(root, [trial, arms.indexOf(arm), agent, c.id].join('-'));
            let stats;
            await session(join(cwd, c.cwd), home, agent, packet => {
              stats = inspect(packet, agent, c, arm, codec, inventories);
            }, c.request);
            return { trial, arm, agent, id: c.id, ...stats };
          }));
          for (const result of pair) {
            if (result.status === 'rejected') throw result.reason;
            rows.push(result.value);
          }
        }
        assert.equal(git('status', '--porcelain'), '');
        console.log(rows.length, 'sessions verified');
      }
    }
  });
  return rows;
}

export async function report(rows) {
  await freeze();
  assert.equal(rows.length, plan.sessions);
  const results = [];
  for (const agent of agents) {
    const sets = { all: cases, ...Object.fromEntries(['code', 'extraction', 'classification', 'writing']
      .map(w => [w, cases.filter(c => c.id.startsWith(w + '-'))])),
      root: cases.filter(c => !c.cwd), cross: cases.filter(c => plan.cross.includes(c.id)),
      local: cases.filter(c => c.cwd && !plan.cross.includes(c.id)) };
    for (const [group, tasks] of Object.entries(sets)) {
      const summary = { agent, group, pairs: tasks.length * trials.length };
      const rates = [];
      for (const trial of trials) {
        const totals = {};
        for (const arm of arms) {
          totals[arm] = 0;
          for (const c of tasks) {
            const subset = rows.filter(r => r.trial === trial && r.agent === agent && r.id === c.id && r.arm === arm);
            assert.equal(subset.length, 1, 'Expected one opening for each matched condition.');
            const [r] = subset;
            const { textBytes, toolBytes, textTokens, toolTokens } = r;
            assert.deepEqual(r, { trial, arm, agent, id: c.id, ...expected(agent, c, arm),
              textBytes, toolBytes, textTokens, toolTokens });
            for (const value of [textBytes, toolBytes, textTokens, toolTokens]) {
              assert.ok(Number.isSafeInteger(value) && value > 0 && value < 2 ** 20);
            }
            assert.ok(textBytes >= r.guideBytes + count(c.request) - 8 && textTokens <= textBytes && toolTokens <= toolBytes);
            totals[arm] += textTokens + toolTokens;
          }
          summary[arm] = (summary[arm] ?? 0) + totals[arm];
        }
        rates.push(100 * (1 - totals.scoped / totals.original));
      }
      results.push({ ...summary, percentLess: +(100 * (1 - summary.scoped / summary.original)).toFixed(2),
        repeats: rates.map(v => v.toFixed(2)).join(' / ') });
    }
  }
  return results;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const flags = process.argv.slice(2);
  if (flags.length === 1 && flags[0] === 'collect') {
    const rows = await collect();
    console.table(await report(rows));
    // Never replace a published run. Only approved numeric fields go to disk.
    await writeFile(here('results.local.json'), JSON.stringify(rows, null, 2) + '\n', { flag: 'wx' });
  } else if (!flags.length) {
    console.table(await report(JSON.parse(await readText(here('results.json')))));
  } else throw new Error('Run with collect for a fresh local trial or no arguments for offline replay.');
}
