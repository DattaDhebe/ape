// A separate transport diagnostic using only synthetic data. The extra part
// contributes an unpredictable value absent from both the role and request.
// Record only the exact-match verdict and the bill for each independent call.
import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { protocol } from './run.mjs';
import { withSetup } from '../projected/setup.mjs';
import { withHomeSlot } from '../../../profiles/home.mjs';
import { withLocalServer, waitForCold } from '../context/cold.mjs';
import { send } from '../route/native.mjs';
import { executable } from '../runtime.mjs';
import { arrange } from '../../../profiles/tail.mjs';
import { checkOpening } from './probe.mjs';

export async function diagnostic() {
  const { plan, hash } = await protocol();
  const receipts = [];
  await withSetup(cwd => withHomeSlot(slot => withLocalServer(async endpoint => {
    await waitForCold(endpoint);
    for (const [agent, version] of Object.entries(plan.agents)) {
      assert.equal(execFileSync(executable(agent), ['--version'], { encoding: 'utf8', windowsHide: true }).trim(), version);
      const first = randomInt(100000, 500000), second = randomInt(500000, 1000000);
      const request = 'Our scanner uses six-digit numbers. The first number is ' + first +
        '. A following note may contain a second number. If absent use zero for the second number. ' +
        'Return only one JSON object with the numeric keys first and second set to the two numbers.';
      let key;
      for (const extra of [false, true]) {
        const result = await send({ agent, cwd, endpoint, slot, request, model: plan.runtime.model, inspect(turn) {
          const run = arrange(turn, cwd, version, true);
          checkOpening(turn, run, 'extraction', key);
          key = run.key;
          const blocks = (agent === 'codex' ? run.packet.input : run.packet.messages)
            .findLast(m => m.role === 'user').content;
          assert.ok(!JSON.stringify(run.packet).includes(String(second)));
          if (extra) blocks.at(-1).text += ' The second number is ' + second + '.';
          return run.packet;
        } });
        const { answer, input, output, cacheRead, cacheWrite, extraCost } = result;
        let pass = false;
        try {
          const json = JSON.parse(answer);
          pass = json.first === first && json.second === (extra ? second : 0) && Object.keys(json).length === 2;
        } catch {}
        receipts.push({ agent, extra, pass, input, output, cacheRead, cacheWrite, extraCost });
      }
    }
  }, { context: plan.context, warm: true })));
  return { hash, receipts };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const result = await diagnostic();
  if (process.argv[2] === 'record') {
    await writeFile(new URL('parts.json', import.meta.url), JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  }
  console.log(result);
}
