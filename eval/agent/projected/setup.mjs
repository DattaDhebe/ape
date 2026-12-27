import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withoutInference } from '../../../scripts/mock-turn.mjs';
import { executable } from '../runtime.mjs';
import { projectAnswer } from '../../../profiles/project-answer.mjs';

const cli = fileURLToPath(new URL('../../../ape-entry.mjs', import.meta.url));

export async function withSetup(work) {
  const parent = await realpath(tmpdir());
  const cwd = await mkdtemp(join(parent, 'ape-projected-'));
  const options = { cwd, windowsHide: true, stdio: 'pipe',
    env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(cwd, '.gitconfig') } };
  try {
    execFileSync('git', ['init', '--quiet', '--template=', '--initial-branch=main'], options);
    execFileSync(process.execPath, [cli, 'setup', '--agent', 'all', '--yes', '--verify'], options);
    const result = await work(cwd);
    execFileSync(process.execPath, [cli, 'setup', '--agent', 'all', '--check'], options);
    return result;
  } finally {
    if (dirname(await realpath(cwd)) !== parent || await realpath(cwd) !== cwd) throw Error('Unexpected temporary path.');
    await rm(cwd, { recursive: true, maxRetries: 10, retryDelay: 200 });
  }
}

export async function mock(plan, cwd) {
  for (const [agent, version] of Object.entries(plan.agents)) {
    const opts = { encoding: 'utf8', windowsHide: true };
    if (execFileSync(executable(agent), ['--version'], opts).trim() !== version) throw Error('Client changed.');
    const request = 'Return only city and id as JSON. {"id":"007","city":"Lyon","event":"2025"}';
    await withoutInference(plan.runtime, async endpoint => {
      const turn = { agent, version, request, cwd, endpoint };
      const hit = await projectAnswer(turn, true);
      if (hit.result !== null || hit.text !== '{"city":"Lyon","id":"007"}') throw Error('Expected local answer.');
      for (const [text, enable] of [[request, false], ['Explain how to format data.', true]]) {
        let verified = false;
        try {
          await projectAnswer({ ...turn, request: text }, enable, value => { verified = value; });
          throw Error('Expected normal continuation.');
        } catch (error) {
          if (!verified || !error.message.startsWith(agent + ' failed (')) throw error;
        }
      }
    });
    console.log(agent, 'confirmed local selection, explicit bypass and ordinary fallback.');
  }
}
