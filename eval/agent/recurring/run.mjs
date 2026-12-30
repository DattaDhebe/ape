import { execFileSync } from 'node:child_process';
import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { sha256, readText } from '../../run.mjs';
import { local } from '../collect.mjs';
import { gradeCode } from '../code-grade.mjs';
import { withProject } from '../prefix/probe.mjs';
import { withMeter } from '../revision/meter.mjs';
import { send } from '../route/native.mjs';
import { version, policy, serve } from '../route/client.mjs';
import { withHomeSlot } from '../../../profiles/home.mjs';
import { adaptCodex, codexContext } from '../../../profiles/ollama.mjs';
import { recurringRole } from '../../../profiles/recurring.mjs';
import { withoutInference } from '../../../scripts/mock-turn.mjs';
import { protocol, agents, active, units, checkUsage } from './protocol.mjs';

export const directory = join(local, 'recurring');
const path = b => join(directory, [b.agent, b.repeat, b.arm].join('-') + '.jsonl');
const header = (study, { agent, repeat, arm }) => ({ planSha256: study.planSha256, agent, repeat, arm });
const setup = fileURLToPath(new URL('../../../setup-entry.mjs', import.meta.url));
const line = value => JSON.stringify(value) + '\n';
const calls = (study, b) => [{ id: 'warmup', request: study.plan.warmup }, ...b.schedule];
const usage = row => Object.fromEntries(units.map(k => [k, row[k]]));
const guideFor = (study, b) => study.plan.guides[b.arm === 'baseline' ? 'baseline' : 'installed'];

function check(study, b, row, task) {
  const { toolsHash, developerParts } = study.plan.tools[b.agent];
  if (row.id !== task.id || typeof row.answer !== 'string' || !same(row.runtime, study.plan.runtime) ||
      row.call.tools !== toolsHash || row.call.guide !== guideFor(study, b) || row.call.topic !== null ||
      (row.call.developerParts ?? 0) !== developerParts || row.call.compact !== active(b, task) ||
      !['client', 'verified', 'metered-exit'].includes(row.status) ||
      (row.status !== 'client' && b.agent !== 'codex') ||
      (row.status === 'metered-exit' && (row.answer !== '' || task.id === 'warmup'))) {
    throw new Error('Invalid trial.');
  }
  checkUsage(row, task.id === 'warmup');
}

export async function readBlock(study, b) {
  const [start, ...rows] = (await readText(path(b))).trimEnd().split('\n').map(s => JSON.parse(s));
  const tasks = calls(study, b);
  if (!same(start, header(study, b)) || !same(rows.pop(), { complete: study.planSha256 }) ||
      rows.length !== tasks.length) throw new Error('Incomplete block. Preserve all starts, no reruns.');
  rows.forEach((row, i) => check(study, b, row, tasks[i]));
  const [warmup, ...trials] = rows;
  return { warmup, trials };
}

async function projectSetup(study, b, cwd, work) {
  const install = (...flags) => execFileSync(process.execPath,
    [setup, 'setup', '--target', cwd, '--yes', ...flags], { windowsHide: true });
  const unchanged = async () => {
    for (const name of ['AGENTS.md', 'CLAUDE.md']) {
      if (await readText(join(cwd, name)) !== study.plan.rule) throw new Error('Changed starting guide.');
    }
  };
  await unchanged();
  if (b.arm !== 'baseline') install('--agent', 'both');
  try {
    for (const name of ['AGENTS.md', 'CLAUDE.md']) {
      const text = await readText(join(cwd, name));
      if (!text.startsWith(study.plan.rule) || sha256(text.trimEnd()) !== guideFor(study, b)) {
        throw new Error('Unexpected installed guide.');
      }
    }
    await work();
  } finally {
    if (b.arm !== 'baseline') install('--undo');
    await unchanged();
  }
}

async function run(study, b, cwd, mock) {
  const { agent, arm } = b;
  const { plan } = study;
  const { runtime, tools } = plan;
  const guide = guideFor(study, b);
  const models = { [arm]: runtime };
  const pinned = { guide, tools, models };
  const client = plan.agents[agent];
  version(study, agent);
  const gate = recurringRole({ agent, version: client, cwd, guide, tools: tools[agent], runtime,
    approvals: arm === 'recurring' ? study.approvals : [] });
  const server = mock ? fn => withoutInference(runtime, fn) : fn => serve(pinned, b, fn);
  const meterFor = agent === 'codex' ? withMeter : (endpoint, fn) => fn(endpoint, null);
  const tasks = !mock ? calls(study, b) : arm === 'recurring' ? study.items : [study.items[0], study.items[9]];
  await server(endpoint => meterFor(endpoint, (url, meter) => withHomeSlot(async slot => {
    if (!mock) await writeFile(path(b), line(header(study, b)), { mode: 0o600, flag: 'wx' });
    for (const task of tasks) {
      const { id, instruction, data, request } = task;
      meter?.reset();
      let inspected, reply, status = 'client';
      const inspect = event => {
        // Verify the stock transport for every arm independently of selection.
        policy(pinned, b, event);
        const packet = gate.select(event, { cwd, version: client, instruction, data });
        const changed = packet !== event.original;
        if (mock && changed) {
          const turn = { cwd, version: client, instruction, data };
          for (const change of [{ cwd: cwd + '/other' }, { version: client + '.1' },
            { instruction: instruction + ' ' }, { data: data + '!' }]) {
            if (gate.select(event, { ...turn, ...change }) !== event.original) throw new Error('Unbound request.');
          }
          for (const change of [{ source: event.source + '!' }, { runtime: { ...runtime, digest: 'unknown' } },
            { original: { ...event.original, tools: [{}] } }]) {
            const other = { ...event, ...change };
            if (gate.select(other, turn) !== other.original) throw new Error('Unbound session.');
          }
        }
        if (inspected || event.request !== request || changed !== active(b, task)) throw new Error('Unexpected route.');
        const { toolsHash, developerParts } = tools[agent];
        if (agent === 'codex' && adaptCodex(packet).parts !== developerParts) throw new Error('Unexpected layout.');
        inspected = { tools: toolsHash, developerParts, guide, topic: null, compact: changed };
        return packet;
      };
      try {
        reply = await send({ agent, cwd, request, endpoint: url, model: runtime.model, inspect, slot });
      } catch (error) {
        if (mock && inspected && error.message.startsWith(agent + ' failed (')) {
          console.log(agent, arm, id, inspected.compact ? 'short' : 'standard');
          continue;
        }
        const cost = await meter?.read();
        if (!cost || !inspected || error.message !== agent + ' failed (1).') throw error;
        reply = { runtime, answer: '', call: inspected, ...cost };
        status = 'metered-exit';
      }
      if (mock || !inspected) throw new Error('Unexpected successful turn.');
      if (meter && status === 'client') {
        const measured = await meter.read();
        if (measured && !same(measured, usage(reply))) throw new Error('Conflicting usage.');
        if (measured) status = 'verified';
      }
      const row = { id, ...reply, status };
      await appendFile(path(b), line(row));
      check(study, b, row, task);
      const res = await fetch(endpoint + '/api/ps', { redirect: 'error', signal: AbortSignal.timeout(5000) });
      const resident = (await res.json()).models;
      if (!res.ok || resident?.length !== 1 || resident[0].digest !== runtime.digest ||
          resident[0].context_length !== codexContext) throw new Error('Unexpected model or context.');
      console.log(agent, b.repeat, arm, id, status, row.input, row.cacheRead, row.output);
    }
    if (!mock) await appendFile(path(b), line({ complete: study.planSha256 }));
  })));
  gate.clear();
}

async function main(action) {
  const study = await protocol();
  if (action === 'audit') {
    for (const t of study.items.filter(t => t.workload === 'code')) {
      if (await gradeCode(t.data, t.tests)) throw new Error('Unreproduced bug.');
    }
    return console.log(study.planSha256, study.items.length, 'tasks', study.blocks.length, 'blocks');
  }
  if (!['collect', 'mock'].includes(action)) throw new Error('Use audit, mock or collect.');
  const mock = action === 'mock';
  for (const agent of agents) version(study, agent);
  if (!mock) await mkdir(directory, { recursive: true, mode: 0o700 });
  await withProject(async cwd => {
    for (const name of ['AGENTS.md', 'CLAUDE.md']) await writeFile(join(cwd, name), study.plan.rule);
    for (const b of study.blocks) {
      if (mock && b.repeat !== 1) continue;
      if (!mock) {
        try { await readBlock(study, b); continue; }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
      }
      await projectSetup(study, b, cwd, () => run(study, b, cwd, mock));
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2]);
