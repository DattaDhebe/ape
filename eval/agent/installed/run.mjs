import { execFileSync } from 'node:child_process';
import { appendFile, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { answer, provider } from '../../../local.mjs';
import { oneObject } from '../../../profiles/installed-json.mjs';
import { codexContext } from '../../../profiles/ollama.mjs';
import { sha256 } from '../../run.mjs';
import { local } from '../collect.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { gradeCode } from '../code-grade.mjs';
import { validateUsage } from '../delivery/run.mjs';
import { executable } from '../runtime.mjs';
import { protocol } from './protocol.mjs';

const line = value => JSON.stringify(value) + '\n';
const directory = join(local, 'installed');
const path = (b, t) => join(directory, b.agent + '-' + b.repeat + '-' + t.id + '.jsonl');
const header = (study, b, t) => ({ planSha256: study.planSha256, agent: b.agent, repeat: b.repeat, id: t.id });
export const retryRequest = t => t.request + '\n\nThe previous response could not be parsed. Return only the requested JSON object.';
const retry = (item, first) => item.workload === 'extraction' && !oneObject(first.answer);

function validate({ plan, guide }, agent, row, first) {
  validateUsage(agent, row, first);
  if (!same(row.runtime, plan.runtime) || row.call.guide !== sha256(guide.trimEnd()) ||
      row.call.topic !== null || row.call.tools !== plan.tools[agent] || typeof row.answer !== 'string' ||
      (row.call.developerParts ?? 0) !== (agent === 'codex' ? 3 : 0)) {
    throw new Error('Unmatched request, client or model.');
  }
}

// Each task begins with a cold cache. A completed task can safely be
// skipped on restart. An unfinished ledger always stops collection.
export async function readTask(study, block, item) {
  const content = await readFile(path(block, item), 'utf8');
  if (!content.endsWith('\n')) throw new Error('Incomplete record.');
  const [start, ...rows] = content.trimEnd().split('\n').map(s => JSON.parse(s));
  if (!same(start, header(study, block, item)) || !same(rows.pop(), { complete: true }) ||
      !rows.length || rows.length !== (retry(item, rows[0]) ? 2 : 1)) throw new Error('Incomplete task ' + item.id);
  rows.forEach((r, i) => validate(study, block.agent, r, i === 0));
  return rows;
}

async function runTask(study, block, item, cwd) {
  const { agent } = block;
  const file = path(block, item);
  // Retry startup only when no request has started.
  for (let attempt = 0; ; attempt++) {
    let started = false;
    try {
      await withLocalServer(async endpoint => {
        if (!same(await provider(endpoint), study.plan.runtime)) throw new Error('Wrong local model.');
        await waitForCold(endpoint);
        started = true;
        await writeFile(file, line(header(study, block, item)), { flag: 'wx', mode: 0o600 });
        async function invoke(request, first) {
          const result = await answer({ agent, cwd, request, endpoint });
          await appendFile(file, line(result));
          validate(study, agent, result, first);
          const state = await fetch(endpoint + '/api/ps', { redirect: 'error', signal: AbortSignal.timeout(10000) });
          const { models } = await state.json();
          if (!state.ok || models?.length !== 1 || models[0].context_length !== codexContext ||
              models[0].digest !== study.plan.runtime.digest) throw new Error('Wrong active model.');
          return result;
        }
        const first = await invoke(item.request, true);
        if (retry(item, first)) await invoke(retryRequest(item), false);
        await appendFile(file, line({ complete: true }));
      }, { warm: true, context: codexContext });
      return;
    } catch (error) {
      if (started || attempt >= 2 || !/timeout|timed out/i.test(error.name + ' ' + error.message)) throw error;
    }
  }
}

async function collect(study) {
  const { plan } = study;
  if (process.version !== plan.node) throw new Error('Unexpected Node version.');
  const options = { encoding: 'utf8', windowsHide: true };
  for (const [agent, version] of Object.entries(plan.agents)) {
    if (execFileSync(executable(agent), ['--version'], options).trim() !== version) throw new Error('Wrong client version.');
  }
  await mkdir(directory, { recursive: true });
  const root = await realpath(tmpdir());
  const cwd = await mkdtemp(join(root, 'ape-installed-'));
  const cli = fileURLToPath(new URL('../../../ape.mjs', import.meta.url));
  const env = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(cwd, '.gitconfig') };
  const project = { ...options, env, cwd };
  try {
    execFileSync('git', ['init', '--quiet', '--template=', '--initial-branch=main'], project);
    execFileSync(process.execPath, [cli, 'setup', '--agent', 'all', '--yes'], project);
    let index = 0;
    for (const block of study.blocks) {
      for (const item of block.schedule) {
        index++;
        try {
          await readTask(study, block, item);
          continue;
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
        }
        for (const guide of ['AGENTS.md', 'CLAUDE.md']) {
          if (await readFile(join(cwd, guide), 'utf8') !== study.guide) throw new Error('Different coding guide.');
        }
        await runTask(study, block, item, cwd);
        const rows = await readTask(study, block, item);
        console.log(index, 'of 124', block.agent, block.repeat, item.id, rows.length, 'call(s)');
      }
    }
    execFileSync(process.execPath, [cli, 'setup', '--agent', 'all', '--check'], project);
  } finally {
    if (dirname(await realpath(cwd)) !== root || await realpath(cwd) !== cwd) throw new Error('Changed temporary path.');
    await rm(cwd, { recursive: true, maxRetries: 10, retryDelay: 200 });
  }
}

async function main(action) {
  const study = await protocol();
  for (const t of study.items.filter(t => t.workload === 'code')) {
    if (await gradeCode(t.original, t.tests) || !await gradeCode(t.reference, t.tests)) throw new Error('Invalid repair.');
  }
  console.log(study.planSha256, 'five reference repairs checked', study.selection);
  if (action === 'collect') await collect(study);
  else if (action !== 'audit') throw new Error('Use audit or collect.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv[2]).catch(error => {
    console.error('Collection stopped. Preserve the private records.', error.code ?? error.name,
      error.message.startsWith('Command failed') ? 'Client or setup failed.' : error.message.slice(0, 100));
    process.exitCode = 1;
  });
}
