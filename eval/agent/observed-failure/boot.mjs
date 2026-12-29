// Same isolated Ollama configuration as ../context/cold.mjs. Allow slow
// machines three minutes for server readiness before starting a segment.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { waitForCold } from '../context/cold.mjs';
import { localModel } from '../route/native.mjs';

async function server(plan, run) {
  const socket = createServer().listen(0,'127.0.0.1');
  await once(socket,'listening');
  const host = '127.0.0.1:' + socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  const endpoint = 'http://' + host;
  const child = spawn('ollama',['serve'],{
    windowsHide:true, stdio:'ignore', env:{
      ...process.env, OLLAMA_HOST:host, OLLAMA_KEEP_ALIVE:'10m', OLLAMA_NUM_PARALLEL:'1',
      OLLAMA_NO_CLOUD:'1', OLLAMA_NOPRUNE:'1', OLLAMA_CONTEXT_LENGTH:String(plan.context),
    },
  });
  const closed = new Promise(resolve => child.once('close',resolve));
  const stop = () => {
    if (child.pid && child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  };
  const interrupt = () => process.exit(1);
  const signals = ['SIGINT','SIGTERM','SIGHUP','SIGBREAK'];
  process.once('exit',stop);
  for (const s of signals) process.once(s,interrupt);
  try {
    await once(child,'spawn');
    const deadline = performance.now() + 180000;
    for (;;) {
      if (child.exitCode !== null || child.signalCode !== null) throw new Error('Local server exited.');
      if (performance.now() >= deadline) throw new Error('Local startup timeout.');
      const res = await fetch(endpoint + '/api/version',{
        redirect:'error',signal:AbortSignal.timeout(5000),
      }).catch(() => null);
      if (res?.ok && (await res.json()).version) break;
      await sleep(500);
    }
    assert.deepEqual(await localModel(plan.runtime.model,endpoint),plan.runtime);
    await waitForCold(endpoint);
    return await run(endpoint);
  } finally {
    stop();
    await closed;
    process.off('exit',stop);
    for (const s of signals) process.off(s,interrupt);
  }
}

export async function cold(plan,work,start = server) {
  for (let i = 0; i < 3; i++) {
    let entered = false;
    try {
      return await start(plan, endpoint => {
        entered = true;
        return work(endpoint);
      });
    } catch (e) {
      if (entered || i === 2 || !/timed out|timeout/i.test(e.message+' '+e.name)) throw e;
      console.log('Local server startup timeout before inference.');
    }
  }
}
